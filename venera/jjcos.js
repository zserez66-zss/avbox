/** JJCOS (Gridea 静态站) 的 Venera 漫画源。
 * 列表: article.custom-article 卡片, 分页 /page/N/ (末页链接可读总页数)
 * 分类: 导航标签 /tag/<id>/ (Cosplay/Japan/Korea/R18), 标签内分页 /tag/<id>/page/N/
 * 搜索: 站点为前端 Fuse 搜索, 索引在 /api/ (约 12MB JSON, 含全部帖子 title/feature/link);
 *       源里拉一次索引缓存后按标题子串过滤, 本地分页 (每页 20 条)
 * 详情: 单图集 = 一个章节; 正文 #post-content 内 img 直出全部图片
 * 帖子 URL 含空格与 CJK 未编码, id 统一 encodeURI
 */

const BASE = "https://jjcos.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}
const SEARCH_PER_PAGE = 20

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

class JJCOS extends ComicSource {
    name = "JJCOS"
    key = "jjcos"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    _searchIndex = null

    parseList(doc) {
        const seen = new Set()
        return doc.querySelectorAll("article.custom-article").map(e => {
            const a = e.querySelector(".fh5co-article-title a") || e.querySelector(".img-box a")
            const img = e.querySelector(".img-box img") || e.querySelector("img")
            return new Comic({
                id: encodeURI(abs(a?.attributes["href"] || "")),
                title: (a?.text || img?.attributes["alt"] || "").trim(),
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: e.querySelector(".date-overlay")?.text?.trim() || "",
            })
        }).filter(c => {
            if (!c.id || !c.title || c.id.includes("/post/about")) return false
            if (seen.has(c.id)) return false
            seen.add(c.id)
            return true
        })
    }

    parseMaxPage(doc, page) {
        let max = null
        for (const a of doc.querySelectorAll("a")) {
            const m = (a.attributes["href"] || "").match(/\/page\/(\d+)\/?$/)
            if (m) {
                const n = parseInt(m[1])
                if (!isNaN(n)) max = max === null ? n : Math.max(max, n)
            }
        }
        return max === null ? null : Math.max(page, max)
    }

    pageUrl(param, page) {
        if (page <= 1) return `${BASE}/${param}`
        return `${BASE}/${param}page/${page}/`
    }

    explore = [{
        title: "JJCOS",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.pageUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "JJCOS",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["全部", "Cosplay", "Japan", "Korea", "R18"],
            categoryParams: ["", "tag/HSQ2151O0wZ/", "tag/_m1OhebEGKK/", "tag/HFU2FLGMsyDB/", "tag/a2_60MJyBG9S/"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const doc = await getHtml(this.pageUrl(param || "", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            if (!this._searchIndex) {
                const res = await Network.get(`${BASE}/api/`, HEADERS)
                if (res.status !== 200) throw `HTTP ${res.status}: ${BASE}/api/`
                this._searchIndex = JSON.parse(res.body).posts || []
            }
            const kw = keyword.trim().toLowerCase()
            const hits = this._searchIndex.filter(p => (p.title || "").toLowerCase().includes(kw))
            const maxPage = Math.max(1, Math.ceil(hits.length / SEARCH_PER_PAGE))
            const comics = hits.slice((page - 1) * SEARCH_PER_PAGE, page * SEARCH_PER_PAGE).map(p => new Comic({
                id: encodeURI(p.link || ""),
                title: (p.title || "").trim(),
                cover: abs(p.feature || ""),
                subTitle: p.dateFormat || "",
            })).filter(c => c.id && c.title)
            return { comics, maxPage }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            const tagnames = doc.querySelectorAll(".tag-container a.tag").map(a => a.text.trim().replace(/^#/, "")).filter(Boolean)
            if (tagnames.length) tags["标签"] = [...new Set(tagnames)]
            const firstImg = doc.querySelector("#post-content img")
            const chapters = new Map()
            chapters.set(url, "图集")
            return new ComicDetails({
                title: (doc.querySelector("h1.fh5co-article-title")?.text || "").trim().replace(/\s*-\s*JJCOS$/, ""),
                cover: abs(firstImg?.attributes["src"]),
                description: "",
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const doc = await getHtml(epId || comicId)
            const seen = new Set()
            const images = []
            for (const img of doc.querySelectorAll("#post-content img")) {
                const u = abs(img.attributes["src"] || img.attributes["data-src"])
                if (u && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(u) && !seen.has(u)) {
                    seen.add(u)
                    images.push(u)
                }
            }
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["jjcos.com"],
            linkToId: (url) => url.includes("jjcos.com/post/") && !url.includes("/post/about") ? encodeURI(url) : null,
        },
    }
}
