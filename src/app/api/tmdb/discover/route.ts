/* eslint-disable @typescript-eslint/no-explicit-any */

import { NextResponse } from 'next/server';

import { getConfig } from '@/lib/config';
import { getTMDBDiscover, getTMDBImageUrl } from '@/lib/tmdb.client';
import { DoubanItem, DoubanResult } from '@/lib/types';

export const runtime = 'nodejs';

/** 排序简写 -> TMDB sort_by */
function resolveSortBy(
  sort: string | null,
  kind: 'movie' | 'tv'
): string {
  switch (sort) {
    case 'rating':
      return 'vote_average.desc';
    case 'newest':
      return kind === 'movie'
        ? 'primary_release_date.desc'
        : 'first_air_date.desc';
    case 'oldest':
      return kind === 'movie'
        ? 'primary_release_date.asc'
        : 'first_air_date.asc';
    case 'popularity':
    default:
      return 'popularity.desc';
  }
}

/** 年代简写 -> 年份区间（TMDB discover 用日期范围表达） */
function resolveYearRange(year: string | null): {
  year?: number;
  yearGte?: string;
  yearLte?: string;
} {
  if (!year || year === 'all') return {};
  // 单一年份，如 2026
  if (/^\d{4}$/.test(year)) {
    return { year: parseInt(year, 10) };
  }
  // 年代，如 2020s
  const decadeMatch = year.match(/^(\d{4})s$/);
  if (decadeMatch) {
    const start = parseInt(decadeMatch[1], 10);
    return {
      yearGte: `${start}-01-01`,
      yearLte: `${start + 9}-12-31`,
    };
  }
  // 更早（1960 年以前）
  if (year === 'earlier') {
    return { yearLte: '1959-12-31' };
  }
  return {};
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const kindParam = searchParams.get('kind') || 'movie';
  const kind: 'movie' | 'tv' = kindParam === 'tv' ? 'tv' : 'movie';
  const genreParam = searchParams.get('genre');
  const genre = genreParam ? parseInt(genreParam, 10) : undefined;
  const lang = searchParams.get('lang') || undefined;
  const country = searchParams.get('country') || undefined;
  const sort = searchParams.get('sort') || 'popularity';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const voteCountGteParam = searchParams.get('vote_count_gte');
  const voteCountLteParam = searchParams.get('vote_count_lte');

  if (genre !== undefined && Number.isNaN(genre)) {
    return NextResponse.json(
      { error: 'genre 参数必须是数字' },
      { status: 400 }
    );
  }

  const { year, yearGte, yearLte } = resolveYearRange(
    searchParams.get('year')
  );

  // 按评分排序时默认要求一定评分数，避免冷门低分条目占位；
  // 调用方显式传了 vote_count_gte / vote_count_lte 则以调用方为准
  let voteCountGte =
    voteCountGteParam !== null
      ? parseInt(voteCountGteParam, 10)
      : undefined;
  let voteCountLte =
    voteCountLteParam !== null
      ? parseInt(voteCountLteParam, 10)
      : undefined;
  if (sort === 'rating' && voteCountGte === undefined && voteCountLte === undefined) {
    voteCountGte = 300;
  }

  try {
    const config = await getConfig();
    const apiKey = config.SiteConfig?.TMDBApiKey;
    const proxy = config.SiteConfig?.TMDBProxy;
    const reverseProxy = config.SiteConfig?.TMDBReverseProxy;

    if (!apiKey) {
      return NextResponse.json(
        { code: 400, message: 'TMDB API Key 未配置' },
        { status: 400 }
      );
    }

    const result = await getTMDBDiscover(
      apiKey,
      {
        kind,
        genre,
        language: lang,
        country,
        year,
        yearGte,
        yearLte,
        sortBy: resolveSortBy(sort, kind),
        voteCountGte,
        voteCountLte,
        page,
      },
      proxy,
      reverseProxy
    );

    if (result.code !== 200) {
      return NextResponse.json(
        { error: '获取 TMDB 探索数据失败', details: `TMDB status ${result.code}` },
        { status: result.code === 401 ? 401 : 500 }
      );
    }

    // 转换为与豆瓣结果兼容的格式，方便前端直接复用
    const list: Array<
      DoubanItem & { tmdb_id: number; media_type: 'movie' | 'tv' }
    > = result.list.map((item) => ({
      id: String(item.id),
      title: item.title,
      poster: getTMDBImageUrl(item.poster_path, 'w500'),
      rate: item.vote_average ? item.vote_average.toFixed(1) : '',
      year: item.release_date ? item.release_date.slice(0, 4) : '',
      tmdb_id: item.id,
      media_type: item.media_type,
    }));

    const response: DoubanResult & {
      page: number;
      total_pages: number;
      total_results: number;
    } = {
      code: 200,
      message: '获取成功',
      list,
      page: result.page,
      total_pages: result.total_pages,
      total_results: result.total_results,
    };

    return NextResponse.json(response, {
      headers: {
        'Cache-Control': 'public, max-age=600, s-maxage=600',
        'CDN-Cache-Control': 'public, s-maxage=600',
        'Vercel-CDN-Cache-Control': 'public, s-maxage=600',
        'Netlify-Vary': 'query',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: '获取 TMDB 探索数据失败', details: (error as Error).message },
      { status: 500 }
    );
  }
}
