// FreeCosplay (freecosplay.net) 的 HentaiPark 站点插件。
// 站点形态：WordPress 的韩国写真/Cosplay 图集站（15160+ 篇，2026-12-15 实测），
// 每个帖子 = 一个图集（单章）；categories 是 coser 名字，tags 是写真厂牌
// （LEEHEE EXPRESS / DJAWA / ArtGravia 等，feed 里的 tag id 为 2026-12-15 实测值）。
// 数据走 WP REST API：/wp-json/wp/v2/posts，per_page/page 分页，
// 总页数在响应头 X-WP-TotalPages；search= 参数搜索。
// 列表封面取 _embed 的 wp:featuredmedia source_url（源站直链 webp）。
// 详情预览图在 content.rendered 里（约 7 张），src 是 i0.wp.com 的 Jetpack CDN
// 地址，必须改写回源站直链并去掉 resize/ssl 参数（i0.wp.com 在用户设备上不可用）。
// 完整图包在原文的网盘下载链接里，本源只展示预览图，详情附原文链接。
const BASE = 'https://freecosplay.net';
const API = BASE + '/wp-json/wp/v2';
const PER_PAGE = 30;
const LIST_FIELDS = 'id,date,slug,link,title,featured_media,_links,_embedded';
const DETAIL_FIELDS = 'id,date,slug,link,title,content,featured_media,_links,_embedded';

const TAG_FEEDS = {
  'leehee-express': 1607,
  artgravia: 1602,
  djawa: 1601,
  bimilstory: 1850,
};

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

// i0.wp.com/freecosplay.net/wp-content/...?resize=..&ssl=1
//   -> https://freecosplay.net/wp-content/...
function deproxy(u) {
  u = decodeEntities(u).trim();
  if (!u) return '';
  const m = /^https?:\/\/i\d\.wp\.com\/(.+)$/.exec(u);
  if (m) return 'https://' + m[1].split('?')[0];
  if (u.startsWith(BASE + '/wp-content/')) return u.split('?')[0];
  return u;
}

function coverOf(post) {
  const fm = post && post._embedded && post._embedded['wp:featuredmedia'] &&
    post._embedded['wp:featuredmedia'][0];
  return deproxy((fm && fm.source_url) || '');
}

function toItem(post) {
  if (!post || !post.id) return null;
  const title = decodeEntities(post.title && post.title.rendered).trim();
  if (!title) return null;
  return { id: String(post.id), title, cover: coverOf(post) };
}

// 详情/章节共用：id 可以是帖子数字 id，也可以是链接解析出的 slug
async function fetchPost(http, id) {
  const sid = String(id || '').trim();
  if (!sid) throw Park.error('NOT_FOUND', '帖子编号无效');
  const qs = '?_embed=wp:featuredmedia,wp:term&_fields=' + DETAIL_FIELDS;
  let url;
  if (/^\d+$/.test(sid)) {
    url = API + '/posts/' + sid + qs;
  } else {
    const slug = sid.replace(/^\/+|\/+$/g, '').split('/').pop();
    url = API + '/posts?slug=' + encodeURIComponent(slug) + '&_embed=wp:featuredmedia,wp:term&_fields=' + DETAIL_FIELDS;
  }
  const res = await http.get(url, { headers: { Accept: 'application/json' }, timeout: 30000 });
  if (!res.ok) throw Park.error('HTTP', '站点返回 HTTP {status}', { status: res.status, params: { status: res.status } });
  const data = res.json();
  const post = Array.isArray(data) ? data[0] : data;
  if (!post || !post.id) throw Park.error('NOT_FOUND', '帖子不存在或已被删除');
  return post;
}

function previewImages(post) {
  const html = (post.content && post.content.rendered) || '';
  const out = [];
  const seen = new Set();
  const re = /<img[^>]+src="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const u = deproxy(m[1]);
    if (u && /\/wp-content\/uploads\//.test(u) && /\.(jpe?g|png|webp|avif)$/i.test(u) && !seen.has(u)) {
      seen.add(u);
      out.push(u);
    }
  }
  return out;
}

Park.register({
  key: 'freecosplay',
  name: 'FreeCosplay',
  version: '0.0.1',
  minAppVersion: '0.9.2',
  type: 'comic',
  category: 'gallery',
  description: 'FreeCosplay 韩国写真/Cosplay 图集：最新与厂牌流，预览图直链，可搜索',
  homepage: BASE,
  domains: ['freecosplay.net'],
  linkPatterns: ['freecosplay\\.net/([a-z0-9\\-]+)/'],
  imageHeaders: { Referer: BASE + '/' },
  network: { mode: 'auto', vpnHint: true },
  defaultFeed: 'latest',
  feeds: [
    { key: 'latest', label: '最新' },
    { key: 'leehee-express', label: 'LEEHEE EXPRESS' },
    { key: 'artgravia', label: 'ArtGravia' },
    { key: 'djawa', label: 'DJAWA' },
    { key: 'bimilstory', label: 'Bimilstory' },
  ],
  searchHint: '搜索 Coser 或关键词',

  async list(extra, page) {
    const p = Math.max(1, Math.floor(Number(page) || 1));
    const url = API + '/posts?per_page=' + PER_PAGE + '&page=' + p + extra +
      '&_embed=wp:featuredmedia&_fields=' + LIST_FIELDS;
    const res = await this.http.get(url, { headers: { Accept: 'application/json' }, timeout: 30000 });
    // WP 对超出总页数的 page 回 400 rest_post_invalid_page_number，按无更多处理
    if (res.status === 400 && p > 1) return { items: [], page: p, hasNext: false };
    if (!res.ok) throw Park.error('HTTP', '站点返回 HTTP {status}', { status: res.status, params: { status: res.status } });
    const data = res.json();
    const items = (Array.isArray(data) ? data : []).map(toItem).filter(Boolean);
    const headers = res.headers || {};
    const totalPages = parseInt(headers['x-wp-totalpages'] || headers['X-WP-TotalPages'] || '', 10);
    const out = { items, page: p, hasNext: Number.isNaN(totalPages) ? items.length >= PER_PAGE : p < totalPages };
    if (!Number.isNaN(totalPages)) out.totalPages = totalPages;
    return out;
  },

  async feed(key, { page }) {
    if (key === 'latest') return this.list('', page);
    const tagId = TAG_FEEDS[key];
    if (tagId === undefined) throw Park.error('CONFIG', '未知列表');
    return this.list('&tags=' + tagId, page);
  },

  async search({ keyword, page }) {
    const kw = String(keyword || '').trim();
    if (!kw) return { items: [], page: 1, hasNext: false };
    return this.list('&search=' + encodeURIComponent(kw), page);
  },

  async detail(id) {
    const post = await fetchPost(this.http, id);
    const images = previewImages(post);
    const groups = [];
    const termGroups = (post._embedded && post._embedded['wp:term']) || [];
    const cats = [];
    const tags = [];
    for (const grp of termGroups) {
      for (const t of grp || []) {
        const name = decodeEntities(t.name).trim();
        if (!name) continue;
        if (t.taxonomy === 'category') cats.push(name);
        else if (t.taxonomy === 'post_tag') tags.push(name);
      }
    }
    if (cats.length) groups.push({ namespace: 'category', label: 'Coser', tags: [...new Set(cats)].map((name) => ({ name, keyword: name })) });
    if (tags.length) groups.push({ namespace: 'tag', label: '厂牌', tags: [...new Set(tags)].map((name) => ({ name, keyword: name })) });
    return {
      id: String(post.id),
      title: decodeEntities(post.title && post.title.rendered).trim(),
      cover: coverOf(post) || images[0] || '',
      url: post.link || BASE + '/' + post.slug + '/',
      pages: images.length || undefined,
      description: images.length ? `预览图 ${images.length} 张，完整图包见原文下载链接。` : '',
      tags: groups,
      chapters: null,
      singleChapterId: 'gallery',
    };
  },

  async chapter(id, chapterId) {
    const post = await fetchPost(this.http, id);
    const images = previewImages(post);
    if (!images.length) throw Park.error('PARSE', '未解析到预览图');
    const referer = post.link || BASE + '/' + post.slug + '/';
    return { pages: images.map((u) => ({ url: u, headers: { Referer: referer } })) };
  },
});
