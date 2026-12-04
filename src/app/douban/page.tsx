/* eslint-disable no-console,react-hooks/exhaustive-deps,@typescript-eslint/no-explicit-any */

'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { GetBangumiCalendarData } from '@/lib/bangumi.client';
import {
  getTMDBDiscover,
  resolveGenreId,
  resolveRegion,
  resolveSort,
  TMDBDiscoverClientParams,
  TMDBDiscoverItem,
} from '@/lib/tmdb-discover.client';
import { DoubanResult } from '@/lib/types';

import BangumiScheduleTimeline from '@/components/BangumiScheduleTimeline';
import DoubanCardSkeleton from '@/components/DoubanCardSkeleton';
import DoubanCustomSelector from '@/components/DoubanCustomSelector';
import DoubanSelector from '@/components/DoubanSelector';
import PageLayout from '@/components/PageLayout';
import VideoCard from '@/components/VideoCard';

function DoubanPageClient() {
  const searchParams = useSearchParams();
  const [doubanData, setDoubanData] = useState<TMDBDiscoverItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectorsReady, setSelectorsReady] = useState(false);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadingRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 用于存储最新参数值的 refs
  const currentParamsRef = useRef({
    type: '',
    primarySelection: '',
    secondarySelection: '',
    multiLevelSelection: {} as Record<string, string>,
    selectedWeekday: '',
    currentPage: 0,
  });

  const type = searchParams.get('type') || 'movie';

  // 获取 runtimeConfig 中的自定义分类数据
  const [customCategories, setCustomCategories] = useState<
    Array<{ name: string; type: 'movie' | 'tv'; query: string }>
  >([]);

  // 选择器状态 - 完全独立，不依赖URL参数
  const [primarySelection, setPrimarySelection] = useState<string>(() => {
    if (type === 'movie') return '热门';
    if (type === 'tv' || type === 'show') return '最近热门';
    if (type === 'anime') return '每日放送';
    return '';
  });
  const [secondarySelection, setSecondarySelection] = useState<string>(() => {
    if (type === 'movie') return '全部';
    if (type === 'tv') return 'tv';
    if (type === 'show') return 'show';
    return '全部';
  });

  // MultiLevelSelector 状态
  const [multiLevelValues, setMultiLevelValues] = useState<
    Record<string, string>
  >({
    type: 'all',
    region: 'all',
    year: 'all',
    platform: 'all',
    label: 'all',
    sort: 'T',
  });

  // 星期选择器状态 - 默认选中今天
  const getTodayWeekday = (): string => {
    const today = new Date().getDay();
    // getDay() 返回 0-6，0 是周日，1-6 是周一到周六
    const weekdayMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return weekdayMap[today];
  };

  const [selectedWeekday, setSelectedWeekday] = useState<string>(() => {
    if (type === 'anime') {
      return getTodayWeekday();
    }
    return '';
  });

  // 每日放送视图模式：grid(卡片) / schedule(时刻表)
  const [viewMode, setViewMode] = useState<'grid' | 'schedule'>('grid');
  const isScheduleView =
    type === 'anime' &&
    primarySelection === '每日放送' &&
    viewMode === 'schedule';

  // 获取自定义分类数据
  useEffect(() => {
    const runtimeConfig = (window as any).RUNTIME_CONFIG;
    if (runtimeConfig?.CUSTOM_CATEGORIES?.length > 0) {
      setCustomCategories(runtimeConfig.CUSTOM_CATEGORIES);
    }
  }, []);

  // 同步最新参数值到 ref
  useEffect(() => {
    currentParamsRef.current = {
      type,
      primarySelection,
      secondarySelection,
      multiLevelSelection: multiLevelValues,
      selectedWeekday,
      currentPage,
    };
  }, [
    type,
    primarySelection,
    secondarySelection,
    multiLevelValues,
    selectedWeekday,
    currentPage,
  ]);

  // 初始化时标记选择器为准备好状态
  useEffect(() => {
    // 短暂延迟确保初始状态设置完成
    const timer = setTimeout(() => {
      setSelectorsReady(true);
    }, 50);

    return () => clearTimeout(timer);
  }, []); // 只在组件挂载时执行一次

  // type变化时立即重置selectorsReady（最高优先级）
  useEffect(() => {
    setSelectorsReady(false);
    setLoading(true); // 立即显示loading状态
  }, [type]);

  // 当type变化时重置选择器状态
  useEffect(() => {
    if (type === 'custom' && customCategories.length > 0) {
      // 自定义分类模式：优先选择 movie，如果没有 movie 则选择 tv
      const types = Array.from(
        new Set(customCategories.map((cat) => cat.type))
      );
      if (types.length > 0) {
        // 优先选择 movie，如果没有 movie 则选择 tv
        let selectedType = types[0]; // 默认选择第一个
        if (types.includes('movie')) {
          selectedType = 'movie';
        } else {
          selectedType = 'tv';
        }
        setPrimarySelection(selectedType);

        // 设置选中类型的第一个分类的 query 作为二级选择
        const firstCategory = customCategories.find(
          (cat) => cat.type === selectedType
        );
        if (firstCategory) {
          setSecondarySelection(firstCategory.query);
        }
      }
      setSelectedWeekday(''); // 清空星期选择
    } else {
      // 原有逻辑
      if (type === 'movie') {
        setPrimarySelection('热门');
        setSecondarySelection('全部');
        setSelectedWeekday(''); // 清空星期选择
      } else if (type === 'tv') {
        setPrimarySelection('最近热门');
        setSecondarySelection('tv');
        setSelectedWeekday(''); // 清空星期选择
      } else if (type === 'show') {
        setPrimarySelection('最近热门');
        setSecondarySelection('show');
        setSelectedWeekday(''); // 清空星期选择
      } else if (type === 'anime') {
        setPrimarySelection('每日放送');
        setSecondarySelection('全部');
        setSelectedWeekday(getTodayWeekday()); // 默认选中今天
      } else {
        setPrimarySelection('');
        setSecondarySelection('全部');
        setSelectedWeekday(''); // 清空星期选择
      }
    }

    // 清空 MultiLevelSelector 状态
    setMultiLevelValues({
      type: 'all',
      region: 'all',
      year: 'all',
      platform: 'all',
      label: 'all',
      sort: 'T',
    });

    // 使用短暂延迟确保状态更新完成后标记选择器准备好
    const timer = setTimeout(() => {
      setSelectorsReady(true);
    }, 50);

    return () => clearTimeout(timer);
  }, [type, customCategories]);

  // 生成骨架屏数据
  const skeletonData = Array.from({ length: 25 }, (_, index) => index);

  // 参数快照比较函数
  const isSnapshotEqual = useCallback(
    (
      snapshot1: {
        type: string;
        primarySelection: string;
        secondarySelection: string;
        multiLevelSelection: Record<string, string>;
        selectedWeekday: string;
        currentPage: number;
      },
      snapshot2: {
        type: string;
        primarySelection: string;
        secondarySelection: string;
        multiLevelSelection: Record<string, string>;
        selectedWeekday: string;
        currentPage: number;
      }
    ) => {
      return (
        snapshot1.type === snapshot2.type &&
        snapshot1.primarySelection === snapshot2.primarySelection &&
        snapshot1.secondarySelection === snapshot2.secondarySelection &&
        snapshot1.selectedWeekday === snapshot2.selectedWeekday &&
        snapshot1.currentPage === snapshot2.currentPage &&
        JSON.stringify(snapshot1.multiLevelSelection) ===
          JSON.stringify(snapshot2.multiLevelSelection)
      );
    },
    []
  );

  // 把当前选择器状态映射为 TMDB discover 参数；
  // 返回 null 表示不走 discover（自定义分类未找到对应项时由调用方报错）
  const buildDiscoverParams = useCallback(
    (page: number): TMDBDiscoverClientParams | null => {
      const ml = multiLevelValues;
      const sort = resolveSort(ml.sort || 'T');
      // 多级选择器传给父组件的是中文 label：'2020年代' -> '2020s'，'更早' -> 'earlier'
      const yearParam =
        !ml.year || ml.year === 'all'
          ? undefined
          : ml.year === '更早'
            ? 'earlier'
            : ml.year.endsWith('年代')
              ? `${ml.year.slice(0, 4)}s`
              : ml.year;
      const mlRegion =
        ml.region && ml.region !== 'all' ? resolveRegion(ml.region) : {};

      // 自定义分类：按名称映射到 TMDB 类型（线上 CUSTOM_CATEGORIES 为空，此分支基本不走）
      if (type === 'custom') {
        const selectedCategory = customCategories.find(
          (cat) =>
            cat.type === primarySelection && cat.query === secondarySelection
        );
        if (!selectedCategory) return null;
        return {
          kind: selectedCategory.type,
          genre: resolveGenreId(selectedCategory.type, selectedCategory.query),
          sort: 'popularity',
          page,
        };
      }

      // 动漫：番剧 / 剧场版走 TMDB 动画类型（每日放送走 Bangumi，不进这里）
      if (type === 'anime') {
        return {
          kind: primarySelection === '番剧' ? 'tv' : 'movie',
          genre: 16,
          ...mlRegion,
          year: yearParam,
          sort,
          page,
        };
      }

      // 电影
      if (type === 'movie') {
        const secondaryRegion =
          secondarySelection && secondarySelection !== '全部'
            ? resolveRegion(secondarySelection)
            : {};
        // “全部”走多级筛选（类型 / 地区 / 年代 / 排序）
        if (primarySelection === '全部') {
          return {
            kind: 'movie',
            genre: resolveGenreId('movie', ml.type),
            ...mlRegion,
            year: yearParam,
            sort,
            page,
          };
        }
        if (primarySelection === '热门') {
          return { kind: 'movie', sort: 'popularity', ...secondaryRegion, page };
        }
        if (primarySelection === '最新') {
          return { kind: 'movie', sort: 'newest', ...secondaryRegion, page };
        }
        if (primarySelection === '豆瓣高分') {
          return { kind: 'movie', sort: 'rating', ...secondaryRegion, page };
        }
        if (primarySelection === '冷门佳片') {
          return {
            kind: 'movie',
            sort: 'rating',
            voteCountGte: 100,
            voteCountLte: 2000,
            ...secondaryRegion,
            page,
          };
        }
        // 兜底：按一级分类名映射类型
        return {
          kind: 'movie',
          genre: resolveGenreId('movie', primarySelection),
          sort: 'popularity',
          ...secondaryRegion,
          page,
        };
      }

      // 电视剧 / 综艺
      if (type === 'tv' || type === 'show') {
        const showGenre = type === 'show' ? 10764 : undefined; // 综艺默认真人秀
        if (primarySelection === '全部') {
          return {
            kind: 'tv',
            genre: resolveGenreId('tv', ml.type) ?? showGenre,
            ...mlRegion,
            year: yearParam,
            sort,
            page,
          };
        }
        // 最近热门：按二级选择过滤
        let extra: { lang?: string; country?: string; genre?: number } = {};
        if (type === 'tv') {
          switch (secondarySelection) {
            case 'tv_domestic':
              extra = { lang: 'zh' };
              break;
            case 'tv_american':
              extra = { lang: 'en' };
              break;
            case 'tv_japanese':
              extra = { lang: 'ja', country: 'JP' };
              break;
            case 'tv_korean':
              extra = { lang: 'ko', country: 'KR' };
              break;
            case 'tv_animation':
              extra = { genre: 16 };
              break;
            case 'tv_documentary':
              extra = { genre: 99 };
              break;
            default:
              break;
          }
        } else {
          extra = { genre: 10764 };
          if (secondarySelection === 'show_domestic') {
            extra = { genre: 10764, lang: 'zh' };
          }
        }
        return { kind: 'tv', sort: 'popularity', ...extra, page };
      }

      return { kind: 'movie', sort: 'popularity', page };
    },
    [type, primarySelection, secondarySelection, multiLevelValues, customCategories]
  );

  // 防抖的数据加载函数
  const loadInitialData = useCallback(async () => {
    // 创建当前参数的快照
    const requestSnapshot = {
      type,
      primarySelection,
      secondarySelection,
      multiLevelSelection: multiLevelValues,
      selectedWeekday,
      currentPage: 0,
    };

    try {
      setLoading(true);
      // 确保在加载初始数据时重置页面状态
      setDoubanData([]);
      setCurrentPage(0);
      setHasMore(true);
      setIsLoadingMore(false);

      let data: DoubanResult;

      if (type === 'anime' && primarySelection === '每日放送') {
        const calendarData = await GetBangumiCalendarData();
        const weekdayData = calendarData.find(
          (item) => item.weekday.en === selectedWeekday
        );
        if (weekdayData) {
          data = {
            code: 200,
            message: 'success',
            list: weekdayData.items
              .filter((item) => item.images) // 过滤掉没有图片的
              .map((item) => ({
                id: item.id?.toString() || '',
                title: item.name_cn || item.name,
                poster:
                  item.images.large ||
                  item.images.common ||
                  item.images.medium ||
                  item.images.small ||
                  item.images.grid,
                rate: item.rating?.score?.toFixed(1) || '',
                year: item.air_date?.split('-')?.[0] || '',
              })),
          };
        } else {
          throw new Error('没有找到对应的日期');
        }
      } else {
        // 其余情况统一走 TMDB discover（电影 / 电视剧 / 综艺 / 动漫番剧剧场版 / 自定义）
        const params = buildDiscoverParams(1);
        if (!params) {
          throw new Error('没有找到对应的分类');
        }
        data = await getTMDBDiscover(params);
      }

      if (data.code === 200) {
        // 检查参数是否仍然一致，如果一致才设置数据
        // 使用 ref 获取最新的当前值
        const currentSnapshot = { ...currentParamsRef.current };

        if (isSnapshotEqual(requestSnapshot, currentSnapshot)) {
          setDoubanData(data.list);
          setHasMore(data.list.length !== 0);
          setLoading(false);
        } else {
          console.log('参数不一致，不执行任何操作，避免设置过期数据');
        }
        // 如果参数不一致，不执行任何操作，避免设置过期数据
      } else {
        throw new Error(data.message || '获取数据失败');
      }
    } catch (err) {
      console.error(err);
      setLoading(false); // 发生错误时总是停止loading状态
    }
  }, [
    type,
    primarySelection,
    secondarySelection,
    multiLevelValues,
    selectedWeekday,
    buildDiscoverParams,
    customCategories,
  ]);

  // 只在选择器准备好后才加载数据
  useEffect(() => {
    // 只有在选择器准备好时才开始加载
    if (!selectorsReady || isScheduleView) {
      return;
    }

    // 清除之前的防抖定时器
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    // 使用防抖机制加载数据，避免连续状态更新触发多次请求
    debounceTimeoutRef.current = setTimeout(() => {
      loadInitialData();
    }, 100); // 100ms 防抖延迟

    // 清理函数
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [
    selectorsReady,
    isScheduleView,
    type,
    primarySelection,
    secondarySelection,
    multiLevelValues,
    selectedWeekday,
    loadInitialData,
  ]);

  // 单独处理 currentPage 变化（加载更多）
  useEffect(() => {
    if (currentPage > 0) {
      const fetchMoreData = async () => {
        // 创建当前参数的快照
        const requestSnapshot = {
          type,
          primarySelection,
          secondarySelection,
          multiLevelSelection: multiLevelValues,
          selectedWeekday,
          currentPage,
        };

        try {
          setIsLoadingMore(true);

          let data: DoubanResult;
          if (type === 'anime' && primarySelection === '每日放送') {
            // 每日放送模式下，不进行数据请求，返回空数据
            data = {
              code: 200,
              message: 'success',
              list: [],
            };
          } else {
            // 其余情况统一走 TMDB discover；TMDB 每页 20 条，页码 = currentPage + 1
            const params = buildDiscoverParams(currentPage + 1);
            if (!params) {
              throw new Error('没有找到对应的分类');
            }
            data = await getTMDBDiscover(params);
          }

          if (data.code === 200) {
            // 检查参数是否仍然一致，如果一致才设置数据
            // 使用 ref 获取最新的当前值
            const currentSnapshot = { ...currentParamsRef.current };

            if (isSnapshotEqual(requestSnapshot, currentSnapshot)) {
              setDoubanData((prev) => [...prev, ...data.list]);
              setHasMore(data.list.length !== 0);
            } else {
              console.log('参数不一致，不执行任何操作，避免设置过期数据');
            }
          } else {
            throw new Error(data.message || '获取数据失败');
          }
        } catch (err) {
          console.error(err);
        } finally {
          setIsLoadingMore(false);
        }
      };

      fetchMoreData();
    }
  }, [
    currentPage,
    type,
    primarySelection,
    secondarySelection,
    customCategories,
    multiLevelValues,
    selectedWeekday,
    buildDiscoverParams,
  ]);

  // 设置滚动监听
  useEffect(() => {
    // 如果没有更多数据或正在加载，则不设置监听
    if (!hasMore || isLoadingMore || loading) {
      return;
    }

    // 确保 loadingRef 存在
    if (!loadingRef.current) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore) {
          setCurrentPage((prev) => prev + 1);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(loadingRef.current);
    observerRef.current = observer;

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [hasMore, isLoadingMore, loading]);

  // 首屏如果未被撑满，仅在第一页时额外请求一次下一页
  useEffect(() => {
    if (
      loading ||
      !selectorsReady ||
      isLoadingMore ||
      !hasMore ||
      doubanData.length === 0 ||
      currentPage !== 0
    ) {
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      const contentEl = contentRef.current;
      if (!contentEl) return;

      const rect = contentEl.getBoundingClientRect();
      const preloadThreshold = window.innerHeight + 120;

      if (rect.bottom < preloadThreshold) {
        setCurrentPage(1);
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [loading, selectorsReady, isLoadingMore, hasMore, doubanData.length, currentPage]);

  // 处理选择器变化
  const handlePrimaryChange = useCallback(
    (value: string) => {
      // 只有当值真正改变时才设置loading状态
      if (value !== primarySelection) {
        setLoading(true);
        // 立即重置页面状态，防止基于旧状态的请求
        setCurrentPage(0);
        setDoubanData([]);
        setHasMore(true);
        setIsLoadingMore(false);

        // 清空 MultiLevelSelector 状态
        setMultiLevelValues({
          type: 'all',
          region: 'all',
          year: 'all',
          platform: 'all',
          label: 'all',
          sort: 'T',
        });

        // 如果是自定义分类模式，同时更新一级和二级选择器
        if (type === 'custom' && customCategories.length > 0) {
          const firstCategory = customCategories.find(
            (cat) => cat.type === value
          );
          if (firstCategory) {
            // 批量更新状态，避免多次触发数据加载
            setPrimarySelection(value);
            setSecondarySelection(firstCategory.query);
          } else {
            setPrimarySelection(value);
          }
        } else {
          // 电视剧和综艺切换到"最近热门"时，重置二级分类为第一个选项
          if ((type === 'tv' || type === 'show') && value === '最近热门') {
            setPrimarySelection(value);
            if (type === 'tv') {
              setSecondarySelection('tv');
            } else if (type === 'show') {
              setSecondarySelection('show');
            }
          } else {
            setPrimarySelection(value);
          }

          // 动漫类型：切换到"每日放送"时设置当天，切换到其他分类时清空星期选择
          if (type === 'anime') {
            if (value === '每日放送') {
              setSelectedWeekday(getTodayWeekday());
            } else {
              setSelectedWeekday('');
            }
          }
        }
      }
    },
    [primarySelection, type, customCategories]
  );

  const handleSecondaryChange = useCallback(
    (value: string) => {
      // 只有当值真正改变时才设置loading状态
      if (value !== secondarySelection) {
        setLoading(true);
        // 立即重置页面状态，防止基于旧状态的请求
        setCurrentPage(0);
        setDoubanData([]);
        setHasMore(true);
        setIsLoadingMore(false);
        setSecondarySelection(value);
      }
    },
    [secondarySelection]
  );

  const handleMultiLevelChange = useCallback(
    (values: Record<string, string>) => {
      // 比较两个对象是否相同，忽略顺序
      const isEqual = (
        obj1: Record<string, string>,
        obj2: Record<string, string>
      ) => {
        const keys1 = Object.keys(obj1).sort();
        const keys2 = Object.keys(obj2).sort();

        if (keys1.length !== keys2.length) return false;

        return keys1.every((key) => obj1[key] === obj2[key]);
      };

      // 如果相同，则不设置loading状态
      if (isEqual(values, multiLevelValues)) {
        return;
      }

      setLoading(true);
      // 立即重置页面状态，防止基于旧状态的请求
      setCurrentPage(0);
      setDoubanData([]);
      setHasMore(true);
      setIsLoadingMore(false);
      setMultiLevelValues(values);
    },
    [multiLevelValues]
  );

  const handleWeekdayChange = useCallback((weekday: string) => {
    setSelectedWeekday(weekday);
  }, []);

  const getPageTitle = () => {
    // 根据 type 生成标题
    return type === 'movie'
      ? '电影'
      : type === 'tv'
      ? '电视剧'
      : type === 'anime'
      ? '动漫'
      : type === 'show'
      ? '综艺'
      : '自定义';
  };

  const getPageDescription = () => {
    if (isScheduleView) {
      return '查看番剧放送时间';
    }
    if (type === 'anime' && primarySelection === '每日放送') {
      return '来自 Bangumi 番组计划的精选内容';
    }
    return '来自 TMDB 的精选内容';
  };

  const getActivePath = () => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);

    const queryString = params.toString();
    const activePath = `/douban${queryString ? `?${queryString}` : ''}`;
    return activePath;
  };

  return (
    <PageLayout activePath={getActivePath()}>
      <div className='px-4 sm:px-10 py-4 sm:py-8 overflow-visible'>
        {/* 页面标题和选择器 */}
        <div className='mb-6 sm:mb-8 space-y-4 sm:space-y-6'>
          {/* 页面标题 */}
          <div>
            <h1 className='text-2xl sm:text-3xl font-bold text-gray-800 mb-1 sm:mb-2 dark:text-gray-200'>
              {getPageTitle()}
            </h1>
            <p className='text-sm sm:text-base text-gray-600 dark:text-gray-400'>
              {getPageDescription()}
            </p>
          </div>

          {/* 选择器组件 */}
          {type !== 'custom' ? (
            <div className='bg-white/60 dark:bg-gray-800/40 rounded-2xl p-4 sm:p-6 border border-gray-200/30 dark:border-gray-700/30 backdrop-blur-sm'>
              <DoubanSelector
                type={type as 'movie' | 'tv' | 'show' | 'anime'}
                primarySelection={primarySelection}
                secondarySelection={secondarySelection}
                onPrimaryChange={handlePrimaryChange}
                onSecondaryChange={handleSecondaryChange}
                onMultiLevelChange={handleMultiLevelChange}
                onWeekdayChange={handleWeekdayChange}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
              />
            </div>
          ) : (
            <div className='bg-white/60 dark:bg-gray-800/40 rounded-2xl p-4 sm:p-6 border border-gray-200/30 dark:border-gray-700/30 backdrop-blur-sm'>
              <DoubanCustomSelector
                customCategories={customCategories}
                primarySelection={primarySelection}
                secondarySelection={secondarySelection}
                onPrimaryChange={handlePrimaryChange}
                onSecondaryChange={handleSecondaryChange}
              />
            </div>
          )}
        </div>

        {/* 内容展示区域 */}
        <div ref={contentRef} className='max-w-[95%] mx-auto mt-8 overflow-visible'>
          {/* 时刻表视图（每日放送） */}
          {isScheduleView ? (
            <BangumiScheduleTimeline weekday={selectedWeekday} />
          ) : (
            /* 内容网格 */
            <div className='justify-start grid grid-cols-3 gap-x-2 gap-y-12 px-0 sm:px-2 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] sm:gap-x-8 sm:gap-y-20'>
              {loading || !selectorsReady
                ? // 显示骨架屏
                  skeletonData.map((index) => (
                    <DoubanCardSkeleton key={index} />
                  ))
                : // 显示实际数据
                  doubanData.map((item, index) => {
                    // 动漫「每日放送」是 Bangumi 数据，保持 douban 通道（实为 Bangumi ID）；
                    // 其余全部走 TMDB
                    const isBangumiItem =
                      type === 'anime' && primarySelection === '每日放送';
                    return (
                      <div key={`${item.title}-${index}`} className='w-full'>
                        <VideoCard
                          from={isBangumiItem ? 'douban' : 'tmdb'}
                          title={item.title}
                          poster={item.poster}
                          douban_id={
                            isBangumiItem ? Number(item.id) : undefined
                          }
                          tmdb_id={!isBangumiItem ? item.tmdb_id : undefined}
                          rate={item.rate}
                          year={item.year}
                          type={type === 'movie' ? 'movie' : ''} // 电影类型严格控制，tv 不控
                          isBangumi={isBangumiItem}
                          isAnime={type === 'anime'}
                        />
                      </div>
                    );
                  })}
            </div>
          )}

          {/* 加载更多指示器 */}
          {!isScheduleView && hasMore && !loading && (
            <div
              ref={(el) => {
                if (el && el.offsetParent !== null) {
                  (
                    loadingRef as React.MutableRefObject<HTMLDivElement | null>
                  ).current = el;
                }
              }}
              className='flex justify-center mt-12 py-8'
            >
              {isLoadingMore && (
                <div className='flex items-center gap-2'>
                  <div className='animate-spin rounded-full h-6 w-6 border-b-2 border-green-500'></div>
                  <span className='text-gray-600'>加载中...</span>
                </div>
              )}
            </div>
          )}

          {/* 没有更多数据提示 */}
          {!isScheduleView && !hasMore && doubanData.length > 0 && (
            <div className='text-center text-gray-500 py-8'>已加载全部内容</div>
          )}

          {/* 空状态 */}
          {!isScheduleView && !loading && doubanData.length === 0 && (
            <div className='text-center text-gray-500 py-8'>暂无相关内容</div>
          )}
        </div>
      </div>
    </PageLayout>
  );
}

export default function DoubanPage() {
  return (
    <Suspense>
      <DoubanPageClient />
    </Suspense>
  );
}
