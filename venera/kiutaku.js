/** Kiutaku (Mitaku 图集站) 的 Venera 漫画源。
 * 列表: .items-row 卡片, 分页用偏移量 ?start=N (每页 20 条)
 * 搜索: /?search=<kw>&start=N
 * 详情: 单图集 = 一个章节; 正文 .article-fulltext 内每页 20 图,
 *       图集自身还有 ?page=N 分页, loadEp 会把所有子页拼齐
 * 图片托管在 mitaku.net, 加载带 Referer
 */

const BASE = "https://kiutaku.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}
const PER_PAGE = 20
// 图片在 mitaku.net 的 CDN 上: 它防盗链偏偏拒绝 kiutaku.com 的 Referer,
// 不带 Referer 或带 mitaku.net 的才放行, 所以图片加载单独用这套头
const IMG_HEADERS = {
    "User-Agent": HEADERS["User-Agent"],
    "Referer": "https://mitaku.net/",
}

function abs(u) {
    if (!u) return ""
    u = u.trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

async function getHtml(url) {
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

class Kiutaku extends ComicSource {
    name = "Kiutaku"
    key = "kiutaku"
    version = "1.0.1"
    minAppVersion = "1.0.0"
    url = ""

    // 图片 CDN (mitaku.net) 2026-12 起套了 Cloudflare 挑战, 直接请求图片会 403。
    // 在源设置里点「登录」用 WebView 打开 mitaku.net 过一次验证, 拿到 cf_clearance 后图片才能加载。
    account = {
        loginWithWebview: {
            url: "https://mitaku.net/",
            checkStatus: (url, title) => {
                if (!url || !title) return false
                if (title.indexOf("moment") !== -1) return false
                if (title.indexOf("Cloudflare") !== -1) return false
                return url.indexOf("mitaku.net") !== -1
            },
        },
    }

    // ---------- 列表 ----------
    parseList(doc) {
        return doc.querySelectorAll(".items-row").map(e => {
            const a = e.querySelector("a.item-link")
            const img = e.querySelector(".item-thumb img")
            const titleEl = e.querySelector(".item-content h2 a") || a
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (titleEl?.text || img?.attributes["alt"] || "").trim(),
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: "",
            })
        }).filter(c => c.id && c.title)
    }

    parseMaxPage(doc, page) {
        let maxStart = null
        for (const a of doc.querySelectorAll("a")) {
            const href = a.attributes["href"] || ""
            const m = href.match(/[?&]start=(\d+)/)
            if (m) {
                const n = parseInt(m[1])
                if (!isNaN(n)) maxStart = maxStart === null ? n : Math.max(maxStart, n)
            }
        }
        if (maxStart === null) return null
        return Math.max(page, Math.floor(maxStart / PER_PAGE) + 1)
    }

    listUrl(param, page, extra = "") {
        const start = (page - 1) * PER_PAGE
        const path = param ? `/${param}` : "/"
        const qs = `start=${start}${extra}`
        return `${BASE}${path}?${qs}`
    }

    explore = [{
        title: "Kiutaku",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.listUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "Kiutaku",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["最新", "热门", "NIKKE", "绝区零", "原神", "鸣潮", "Byoru", "Umeko J", "Rumipeach", "Tiny Asa"],
            categoryParams: ["", "hot", "tag/899", "tag/1607", "tag/425", "tag/1723", "tag/516", "tag/677", "tag/2077", "tag/1395"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const doc = await getHtml(this.listUrl(param || "", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const doc = await getHtml(this.listUrl("", page, `&search=${encodeURIComponent(keyword)}`))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            const tagnames = doc.querySelectorAll(".item-tags a.tag").map(a => a.text.trim()).filter(Boolean)
            if (tagnames.length) tags["标签"] = [...new Set(tagnames)]
            const firstImg = doc.querySelector(".article-fulltext img")
            const chapters = new Map()
            chapters.set(url, "图集")
            return new ComicDetails({
                title: doc.querySelector("h1")?.text?.trim(),
                cover: abs(firstImg?.attributes["src"]),
                description: "",
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const base = epId || comicId
            const images = []
            const seen = new Set()
            const collect = (doc) => {
                for (const img of doc.querySelectorAll(".article-fulltext img")) {
                    const u = abs(img.attributes["src"] || img.attributes["data-src"])
                    if (u && !seen.has(u)) {
                        seen.add(u)
                        images.push(u)
                    }
                }
            }
            const first = await getHtml(base)
            collect(first)
            // 图集子页: 从分页链接读最大页数
            let maxSub = 1
            for (const a of first.querySelectorAll("a.pagination-link")) {
                const m = (a.attributes["href"] || "").match(/[?&]page=(\d+)/)
                if (m) maxSub = Math.max(maxSub, parseInt(m[1]))
            }
            for (let p = 2; p <= maxSub; p++) {
                collect(await getHtml(`${base}?page=${p}`))
            }
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: IMG_HEADERS }),
        onThumbnailLoad: (url) => ({ headers: IMG_HEADERS }),
        link: {
            domains: ["kiutaku.com"],
            linkToId: (url) => /^https:\/\/kiutaku\.com\/\d+$/.test(url) ? url : null,
        },
    }
}
