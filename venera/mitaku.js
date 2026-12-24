/** Mitaku（mitaku.net）Venera 漫画源
 * WordPress（ColorMag 主题）cosplay 图集站：每个帖子 = 一本单章图集，
 * 详情页 .entry-content 内 msacwl 滑块 data-lazy 一次给出全部原图。
 * 全站（含图片）套 Cloudflare 挑战：首次使用先到源设置点「登录」，
 * 在内置浏览器打开 mitaku.net 过一次验证，拿到 cf_clearance 后再用。
 * 结构依据 2026-11 存档页确认；沙箱直连被 CF 挡，未能实测（见交付说明）。
 */

const BASE = "https://mitaku.net"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Referer": BASE + "/",
}

function abs(u) {
    if (!u) return ""
    u = String(u).trim()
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

class Mitaku extends ComicSource {
    name = "Mitaku"
    key = "mitaku"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    account = {
        loginWithWebview: {
            url: BASE + "/",
            checkStatus: (url, title) => !!url && url.includes("mitaku.net") && !/moment|Cloudflare|challenge/i.test(title || ""),
        },
        logout: () => Network.deleteCookies(BASE),
    }

    // ---------- 列表 ----------
    parseList(doc) {
        const seen = new Set()
        const comics = []
        for (const e of doc.querySelectorAll("article.post")) {
            const a = e.querySelector(".entry-title a") || e.querySelector(".featured-image a")
            const img = e.querySelector(".featured-image img")
            const id = abs(a?.attributes["href"] || "")
            const title = (a?.attributes["title"] || a?.text || img?.attributes["alt"] || "").trim()
            if (!id || !title || seen.has(id)) continue
            seen.add(id)
            comics.push(new Comic({
                id,
                title,
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: e.querySelector(".entry-date")?.text?.trim() || "",
            }))
        }
        return comics
    }

    parseMaxPage(doc, page) {
        let max = page
        for (const a of doc.querySelectorAll("a")) {
            const m = (a.attributes["href"] || "").match(/\/page\/(\d+)\//)
            if (m) max = Math.max(max, parseInt(m[1]))
        }
        return max
    }

    async loadList(path, page) {
        const url = page > 1 ? `${BASE}${path}page/${page}/` : `${BASE}${path}`
        const doc = await getHtml(url)
        return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
    }

    explore = [{
        title: "Mitaku",
        type: "multiPageComicList",
        load: async (page) => this.loadList("/", page),
    }]

    category = {
        title: "Mitaku",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["最新", "Ero Cosplay", "Nude"],
            categoryParams: ["/", "/category/ero-cosplay/", "/category/nude/"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => this.loadList(param || "/", page),
    }

    // WordPress 原生搜索（站内另有 Ajax Search 插件，?s= 为 WP 标准路由）
    search = {
        load: async (keyword, options, page) => {
            const q = encodeURIComponent(keyword)
            const url = page > 1 ? `${BASE}/page/${page}/?s=${q}` : `${BASE}/?s=${q}`
            const doc = await getHtml(url)
            const comics = this.parseList(doc)
            return { comics, maxPage: comics.length ? this.parseMaxPage(doc, page) : page }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            const tagnames = doc.querySelectorAll(".tag-links a").map(a => a.text.trim()).filter(Boolean)
            if (tagnames.length) tags["标签"] = [...new Set(tagnames)]
            const cats = doc.querySelectorAll(".cat-links a").map(a => a.text.trim()).filter(Boolean)
            if (cats.length) tags["分类"] = [...new Set(cats)]
            const firstImg = doc.querySelector(".entry-content img.msacwl-img")
            const chapters = new Map([[url, "图集"]])
            return new ComicDetails({
                title: doc.querySelector("h1.entry-title")?.text?.trim() || doc.querySelector("h1")?.text?.trim(),
                cover: abs(firstImg?.attributes["data-lazy"] || firstImg?.attributes["src"]),
                description: "",
                tags,
                chapters,
                url,
            })
        },

        loadEp: async (comicId, epId) => {
            const doc = await getHtml(epId || comicId)
            const images = []
            const seen = new Set()
            const push = (u) => {
                u = abs(u)
                if (u && u.includes("/wp-content/uploads/") && !/spacer|logo/i.test(u) && !seen.has(u)) {
                    seen.add(u)
                    images.push(u)
                }
            }
            for (const img of doc.querySelectorAll(".entry-content img.msacwl-img")) {
                push(img.attributes["data-lazy"] || img.attributes["src"])
            }
            if (!images.length) {
                for (const a of doc.querySelectorAll(".entry-content a.msacwl-img-link")) {
                    push(a.attributes["data-mfp-src"])
                }
            }
            if (!images.length) {
                for (const img of doc.querySelectorAll(".entry-content img")) {
                    push(img.attributes["data-src"] || img.attributes["src"])
                }
            }
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({
            headers: { ...HEADERS, "Referer": epId || comicId || BASE + "/" },
        }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["mitaku.net"],
            linkToId: (url) => /^https:\/\/mitaku\.net\/[a-z-]+\/[^/]+\/?$/.test(url) ? url : null,
        },
    }
}
