/* eslint-disable no-console */

'use client';

import { DoubanItem, DoubanResult } from '@/lib/types';

/**
 * TMDB 探索接口的客户端封装：返回与豆瓣结果兼容的格式，
 * 列表项额外带 tmdb_id / media_type，供 VideoCard 以 from='tmdb' 渲染。
 */

/** 探索结果列表项：豆瓣格式 + TMDB 标识（tmdb_id 为空时表示 Bangumi 数据） */
export interface TMDBDiscoverItem extends DoubanItem {
  tmdb_id?: number;
  media_type?: 'movie' | 'tv';
}

export interface TMDBDiscoverResult extends DoubanResult {
  list: TMDBDiscoverItem[];
  page?: number;
  total_pages?: number;
  total_results?: number;
}

export interface TMDBDiscoverClientParams {
  kind: 'movie' | 'tv';
  genre?: number;
  lang?: string;
  country?: string;
  /** 年份：'2026' | '2020s' | 'earlier' | 'all' */
  year?: string;
  sort?: 'popularity' | 'rating' | 'newest' | 'oldest';
  voteCountGte?: number;
  voteCountLte?: number;
  page?: number;
}

export async function getTMDBDiscover(
  params: TMDBDiscoverClientParams
): Promise<TMDBDiscoverResult> {
  const query = new URLSearchParams();
  query.set('kind', params.kind);
  if (params.genre) query.set('genre', String(params.genre));
  if (params.lang) query.set('lang', params.lang);
  if (params.country) query.set('country', params.country);
  if (params.year && params.year !== 'all') {
    query.set('year', params.year);
  }
  if (params.sort) query.set('sort', params.sort);
  if (params.voteCountGte !== undefined) {
    query.set('vote_count_gte', String(params.voteCountGte));
  }
  if (params.voteCountLte !== undefined) {
    query.set('vote_count_lte', String(params.voteCountLte));
  }
  query.set('page', String(params.page && params.page > 0 ? params.page : 1));

  const response = await fetch(`/api/tmdb/discover?${query.toString()}`);
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  return response.json();
}

/** 豆瓣分类中文名 -> TMDB 类型 ID（无对等类型的返回 undefined，即不过滤） */
const GENRE_BY_LABEL: Record<string, number> = {
  喜剧: 35,
  爱情: 10749,
  恋爱: 10749,
  动作: 28,
  科幻: 878,
  悬疑: 9648,
  犯罪: 80,
  惊悚: 53,
  冒险: 12,
  音乐: 10402,
  歌舞: 10402,
  历史: 36,
  古装: 36,
  奇幻: 14,
  魔幻: 14,
  恐怖: 27,
  战争: 10752,
  西部: 37,
  纪录片: 99,
  纪录: 99,
  家庭: 10751,
  剧情: 18,
  人性: 18,
  青春: 18,
  动画: 16,
  二次元: 16,
  国漫: 16,
  定格动画: 16,
  美国动画: 16,
  儿童: 10762,
  真人秀: 10764,
  脱口秀: 10767,
  武侠: 28,
  灾难: 28,
  黑色幽默: 35,
  恶搞: 35,
  动物: 99,
};

/** 电视剧专用的类型映射（与电影不同的部分） */
const TV_GENRE_OVERRIDE: Record<string, number> = {
  儿童: 10762,
  动作冒险: 10759,
  科幻奇幻: 10765,
  战争政治: 10768,
};

export function resolveGenreId(
  kind: 'movie' | 'tv',
  label: string
): number | undefined {
  if (!label || label === '全部' || label === 'all') return undefined;
  if (kind === 'tv' && TV_GENRE_OVERRIDE[label] !== undefined) {
    return TV_GENRE_OVERRIDE[label];
  }
  return GENRE_BY_LABEL[label];
}

/** 地区中文名 -> TMDB 语言 / 出品国家（无对等筛选的返回空对象） */
export function resolveRegion(label: string): {
  lang?: string;
  country?: string;
} {
  switch (label) {
    case '华语':
      return { lang: 'zh' };
    case '欧美':
      return { lang: 'en' };
    case '韩国':
      return { lang: 'ko', country: 'KR' };
    case '日本':
      return { lang: 'ja', country: 'JP' };
    case '中国大陆':
      return { lang: 'zh', country: 'CN' };
    case '美国':
      return { lang: 'en', country: 'US' };
    case '中国香港':
      return { country: 'HK' };
    case '中国台湾':
      return { country: 'TW' };
    case '英国':
      return { lang: 'en', country: 'GB' };
    case '法国':
      return { lang: 'fr', country: 'FR' };
    case '德国':
      return { lang: 'de', country: 'DE' };
    case '意大利':
      return { lang: 'it', country: 'IT' };
    case '西班牙':
      return { lang: 'es', country: 'ES' };
    case '印度':
      return { lang: 'hi', country: 'IN' };
    case '泰国':
      return { lang: 'th', country: 'TH' };
    case '俄罗斯':
      return { lang: 'ru', country: 'RU' };
    case '加拿大':
      return { lang: 'en', country: 'CA' };
    case '澳大利亚':
      return { lang: 'en', country: 'AU' };
    case '爱尔兰':
      return { lang: 'en', country: 'IE' };
    case '瑞典':
      return { lang: 'sv', country: 'SE' };
    case '巴西':
      return { lang: 'pt', country: 'BR' };
    case '丹麦':
      return { lang: 'da', country: 'DK' };
    default:
      return {};
  }
}

/** 多级选择器的排序值（T/U/R/S）-> discover 排序 */
export function resolveSort(
  sortValue: string
): 'popularity' | 'rating' | 'newest' | 'oldest' {
  switch (sortValue) {
    case 'S':
      return 'rating';
    case 'R':
      return 'newest';
    case 'U':
    case 'T':
    default:
      return 'popularity';
  }
}

/** TV 区旧豆瓣 tag -> discover 参数（热门 / 高分 / 动作 / 国产剧 / 综艺 …） */
export function resolveDoubanTag(
  kind: 'movie' | 'tv',
  tag: string
): Omit<TMDBDiscoverClientParams, 'kind' | 'page'> {
  switch (tag) {
    case '热门':
      return { sort: 'popularity' };
    case '高分':
      return { sort: 'rating' };
    case '动作':
      return { genre: 28, sort: 'popularity' };
    case '科幻':
      return { genre: 878, sort: 'popularity' };
    case '国产剧':
      return { lang: 'zh', sort: 'popularity' };
    case '美剧':
      return { lang: 'en', sort: 'popularity' };
    case '韩剧':
      return { lang: 'ko', sort: 'popularity' };
    case '综艺':
      return { genre: 10764, sort: 'popularity' };
    case '大陆综艺':
      return { genre: 10764, lang: 'zh', sort: 'popularity' };
    case '韩国综艺':
      return { genre: 10764, lang: 'ko', sort: 'popularity' };
    case '脱口秀':
      return { genre: 10767, sort: 'popularity' };
    case '动画':
      return { genre: 16, sort: 'popularity' };
    case '日本动画':
      return { genre: 16, lang: 'ja', sort: 'popularity' };
    case '国产动画':
      return { genre: 16, lang: 'zh', sort: 'popularity' };
    default: {
      // 兜底：按中文名映射类型
      const genre = resolveGenreId(kind, tag);
      return genre ? { genre, sort: 'popularity' } : { sort: 'popularity' };
    }
  }
}
