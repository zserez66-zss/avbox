// TwiClip (twiclip.app) 的 HentaiPark 站点插件。
// 站点形态：X / Twitter 视频聚合排行榜（推特视频排行榜与下载工具），
// 数据走站内 JSON 接口：GET /api/clips?board=&q=&duration=&likes=&sort=&offset=
//   board: all=全部（11 万+）/ heat=热度榜（约 400 条）
//   sort:  rank / likes / views / duration（其余值接口回 400）
//   每页固定 40 条，offset 分页；返回 { total, items[] }，
//   item 只有 id / rank / likes / views / duration_seconds / page（原帖链接），
//   没有标题和作者，卡片标题按榜单名次与点赞数合成（与站内封面墙呈现一致）。
// 封面：/media/cover/<id>（JPEG 直出）；播放：/media/video/<id>（MP4，
// 站点对机房出口回 403 Unauthorized，应用内走 native 会话带站点 origin 播放，
// 真机结果为准）。
const BASE = 'https://twiclip.app';
const PAGE_SIZE = 40;

function fmtCount(n) {
  n = Number(n) || 0;
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
  return String(n);
}

function toItem(raw) {
  const id = String((raw && raw.id) || '');
  if (!id) return null;
  const likes = Number(raw.likes) || 0;
  const rank = Number(raw.rank) || 0;
  const title = (rank ? '#' + rank + ' ' : '') +
    (likes ? fmtCount(likes) + ' 赞' : '推特视频');
  const item = {
    id,
    title,
    cover: BASE + '/media/cover/' + encodeURIComponent(id),
    mediaKind: 'video',
  };
  if (Number(raw.duration_seconds)) item.duration = Math.round(Number(raw.duration_seconds));
  if (likes) item.likes = likes;
  if (Number(raw.views)) item.views = Number(raw.views);
  return item;
}

Park.register({
  key: 'twiclip',
  name: 'TwiClip',
  version: '0.0.1',
  minAppVersion: '0.9.2',
  type: 'video',
  category: 'shortvideo',
  description: '推特视频排行榜：热度榜、点赞/播放排序与关键词搜索',
  homepage: BASE,
  domains: ['twiclip.app'],
  linkPatterns: ['twiclip\\.app'],
  imageHeaders: { Referer: BASE + '/' },
  network: { mode: 'auto', vpnHint: true },
  media: { mode: 'native', scope: 'session', origin: BASE },
  defaultFeed: 'heat',
  feeds: [
    { key: 'heat', label: '热度榜' },
    { key: 'likes', label: '点赞最多' },
    { key: 'views', label: '播放最多' },
    { key: 'duration', label: '时长最长' },
  ],
  searchHint: '搜索分类',

  async clips(board, sort, q, page) {
    const p = Math.max(1, Math.floor(Number(page) || 1));
    const offset = (p - 1) * PAGE_SIZE;
    const url = BASE + '/api/clips?board=' + encodeURIComponent(board) +
      '&q=' + encodeURIComponent(q || '') +
      '&duration=&likes=&sort=' + encodeURIComponent(sort) +
      '&offset=' + offset;
    const res = await this.http.get(url, {
      headers: { Accept: 'application/json', Referer: BASE + '/?view=heat&sort=rank' },
      timeout: 30000,
    });
    if (!res.ok) throw Park.error('HTTP', '站点返回 HTTP {status}', { status: res.status, params: { status: res.status } });
    let data;
    try { data = res.json(); } catch (_) { throw Park.error('PARSE', '站点返回的数据无效'); }
    const rawItems = (data && Array.isArray(data.items)) ? data.items : [];
    const items = rawItems.map(toItem).filter(Boolean);
    if (!items.length && p <= 1 && !q) throw Park.error('PARSE', '未解析到视频列表');
    const total = Number(data && data.total) || 0;
    const totalPages = total ? Math.ceil(total / PAGE_SIZE) : undefined;
    return {
      items,
      page: p,
      totalPages,
      hasNext: total ? offset + items.length < total : items.length >= PAGE_SIZE,
    };
  },

  async feed(key, { page }) {
    if (key === 'heat') return this.clips('heat', 'rank', '', page);
    if (key === 'likes' || key === 'views' || key === 'duration') {
      return this.clips('all', key, '', page);
    }
    throw Park.error('CONFIG', '未知视频列表');
  },

  async search(req = {}) {
    const keyword = String(req.keyword || '').trim();
    if (!keyword) return { items: [], page: 1, hasNext: false };
    return this.clips('all', 'rank', keyword, req.page);
  },

  async detail(id, preview) {
    const sid = String(id || '').trim();
    if (!sid) throw Park.error('NOT_FOUND', '视频编号无效');
    const item = {
      id: sid,
      title: (preview && preview.title) || '推特视频',
      cover: BASE + '/media/cover/' + encodeURIComponent(sid),
      url: BASE + '/?view=heat&sort=rank',
      description: '',
      chapters: null,
      mediaKind: 'video',
    };
    if (preview) {
      if (preview.duration) item.duration = preview.duration;
      if (preview.likes) item.likes = preview.likes;
      if (preview.views) item.views = preview.views;
    }
    return item;
  },

  async videos(id) {
    const sid = String(id || '').trim();
    if (!sid) throw Park.error('NOT_FOUND', '视频编号无效');
    return [{
      url: BASE + '/media/video/' + encodeURIComponent(sid),
      format: 'mp4',
      quality: 0,
      label: '原画',
      preferred: true,
    }];
  },
});
