/** 16K图片资源库 (16k.club) 的 Venera 漫画源。
 *  站点形态：每个帖子 = 一个图集（单章）。最新流 /?p=N&size=50（50 条/页），
 *  最佳榜 /top.html（单页）。详情页图片在 div.position-relative 的 img 里：
 *  src 是展示版 .webp，data-src 是 .jpg 原图——本源取 data-src 原图。
 *  少数老帖是视频帖（<video> mp4），阅读器里只能给封面图，详情里会注明。
 *  本站没有站内搜索（导航搜索跳外部站），故不实现 search。
 */

const BASE = "https://16k.club"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}

function abs(u) {
    if (!u) return ""
    u = u.trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

function isChallenge(res) {
    return (res.status === 403 || res.status === 503) &&
        /Just a moment|cf-browser-verification|challenge-platform|_cf_chl_opt/i.test(res.body || "")
}

async function getHtml(url) {
    const res = await Network.get(url, HEADERS)
    if (isChallenge(res)) throw "站点开启了 Cloudflare 验证：到源设置里点「登录」，在内置浏览器过一次验证后再用"
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

// 详情页图集：div.position-relative 里的 img。
// 每张图同时有 src(.webp 展示版) 和 data-src(.jpg 原图)，取原图，缺失时退回 src。
// 只收图片 CDN 域名，天然排除广告位（广告图不在 position-relative 容器里）。
function galleryImages(doc, title) {
    const out = []
    for (const div of doc.querySelectorAll("div.position-relative")) {
        const img = div.querySelector("img")
        if (!img) continue
        const u = abs(img.attributes["data-src"] || img.attributes["src"] || "")
        if (u.includes("img.16k.club") && !out.includes(u)) out.push(u)
    }
    if (out.length) return out
    // 兜底：全页带帖子标题 alt 的 CDN 图（图集图 alt=标题，广告图 alt 是广告词）
    for (const img of doc.querySelectorAll("img")) {
        const u = abs(img.attributes["data-src"] || img.attributes["src"] || "")
        if (u.includes("img.16k.club") && (img.attributes["alt"] || "").trim() === title && !out.includes(u)) out.push(u)
    }
    return out
}

class Club16k extends ComicSource {
    name = "16K图片资源库"
    key = "club16k"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // 站点挂 Cloudflare：若 App 内被挡，用内置浏览器过一次验证，cookie 自动同步
    account = {
        loginWithWebview: {
            url: BASE + "/",
            checkStatus: (url, title) => !!url && url.includes("16k.club") && !/moment|Cloudflare|challenge/i.test(title || ""),
        },
        logout: () => Network.deleteCookies(BASE),
    }

    // ---------- 最新流卡片 ----------
    parseGrid(doc) {
        return doc.querySelectorAll(".grid-item").map(e => {
            const a = e.querySelector('a[href*="/post/"]') || e.querySelector("a")
            const img = e.querySelector("img")
            const href = a?.attributes["href"] || ""
            const title = (img?.attributes["alt"] || a?.attributes["title"] || "").trim()
            const badge = (e.querySelector(".badge")?.text || "").trim()
            return new Comic({
                id: abs(href),
                title,
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: /^\d+$/.test(badge) ? `${badge}P` : "",
            })
        }).filter(c => c.id.includes("/post/") && c.title && !/广告|推广/.test(c.title))
    }

    // ---------- 最佳榜卡片（Tailwind 版式） ----------
    parseTop(doc) {
        return doc.querySelectorAll(".bg-gray-100").map(e => {
            const a = e.querySelector('a[href*="/post/"]') || e.querySelector("a")
            const img = e.querySelector("img")
            const href = a?.attributes["href"] || ""
            const title = (e.querySelector("h2")?.text || img?.attributes["alt"] || "").trim()
            const clicks = (e.querySelector("h3")?.text || "").trim()
            return new Comic({
                id: abs(href),
                title,
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: clicks,
            })
        }).filter(c => c.id.includes("/post/") && c.title && !/广告|推广/.test(c.title))
    }

    parseMaxPage(doc, page) {
        let max = page
        for (const a of doc.querySelectorAll("a")) {
            const m = /[?&]p=(\d+)/.exec(a.attributes["href"] || "")
            if (m) max = Math.max(max, parseInt(m[1]))
        }
        return max
    }

    async loadLatest(page) {
        const doc = await getHtml(`${BASE}/?p=${page}&size=50`)
        return { comics: this.parseGrid(doc), maxPage: this.parseMaxPage(doc, page) }
    }

    async loadTop(page) {
        if (page > 1) return { comics: [], maxPage: 1 }
        const doc = await getHtml(`${BASE}/top.html`)
        return { comics: this.parseTop(doc), maxPage: 1 }
    }

    explore = [
        {
            title: "最新",
            type: "multiPageComicList",
            load: async (page) => this.loadLatest(page),
        },
        {
            title: "最佳",
            type: "multiPageComicList",
            load: async (page) => this.loadTop(page),
        },
    ]

    category = {
        title: "16K图片资源库",
        parts: [{
            name: "榜单",
            type: "fixed",
            categories: ["最新", "最佳"],
            categoryParams: ["latest", "top"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            return param === "top" ? this.loadTop(page) : this.loadLatest(page)
        },
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const title = (doc.querySelector("h1")?.text || "").trim()
            const images = galleryImages(doc, title)
            const og = doc.querySelector('meta[property="og:image"]')?.attributes["content"]
            const video = doc.querySelector("video")
            const isVideo = !images.length && !!video
            const cover = abs(og || images[0] || video?.attributes["poster"] || "")
            const chapters = new Map()
            chapters.set(url, isVideo ? "视频帖封面" : `图集（${images.length}P）`)
            return new ComicDetails({
                title,
                cover,
                description: isVideo
                    ? "本帖是视频帖：阅读器内只能显示封面图，视频请到站点页面观看。"
                    : `共 ${images.length} 张图片（原图）。`,
                tags: { "类型": [isVideo ? "视频帖" : "图集"] },
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const url = epId || comicId
            const doc = await getHtml(url.startsWith("http") ? url : abs(url))
            const title = (doc.querySelector("h1")?.text || "").trim()
            const images = galleryImages(doc, title)
            if (images.length) return { images }
            // 视频帖：只给封面（poster / og:image）
            const poster = doc.querySelector("video")?.attributes["poster"]
                || doc.querySelector('meta[property="og:image"]')?.attributes["content"]
            return { images: poster ? [abs(poster)] : [] }
        },
        onImageLoad: (url, comicId, epId) => ({
            headers: { ...HEADERS, "Referer": epId || comicId || BASE + "/" },
        }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["16k.club"],
            linkToId: (url) => url.includes("/post/") ? url : null,
        },
    }
}
