/** 肉漫屋 rouman5.com 的 Venera 漫画源。
 * 列表: /books (全部) / ?continued=true (連載中) / ?continued=false (已完結)
 *       分页参数 page 是 0 起: UI 第 N 页 = page=N-1
 *       卡片 a.site-comic, 封面在 CDN (kelv47.xyz) 上
 * 搜索: /search?term=<kw> (服务端渲染结果)
 * 详情: 章节 .site-chapters a.site-chapter-link, 正序 /books/<id>/<话序 0起>
 * 阅读: 章节页 SSR 数据流里带 imagePaths 数组 (towm85.xyz 分片 CDN), 正则提取
 */

const BASE = "https://rouman5.com"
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

async function getRaw(url) {
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return res.body
}

async function getHtml(url) {
    return new HtmlDocument(await getRaw(url))
}

class Rouman5 extends ComicSource {
    name = "肉漫屋"
    key = "rouman5"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    parseList(doc) {
        return doc.querySelectorAll("a.site-comic").map(e => {
            const img = e.querySelector(".site-comic-cover img") || e.querySelector("img")
            const h3 = e.querySelector("h3")
            const meta = e.querySelector(".site-comic-meta")
            return new Comic({
                id: abs(e.attributes["href"] || ""),
                title: (h3?.attributes["title"] || h3?.text || img?.attributes["alt"] || "").trim(),
                cover: abs(img?.attributes["src"]),
                subTitle: (meta?.text || "").trim().replace(/\s+/g, " "),
            })
        }).filter(c => c.id && c.title)
    }

    parseMaxPage(doc, page) {
        let max = null
        for (const a of doc.querySelectorAll("a")) {
            const m = (a.attributes["href"] || "").match(/[?&]page=(\d+)/)
            if (m) {
                const n = parseInt(m[1]) + 1  // 参数 0 起 -> UI 页数
                if (!isNaN(n)) max = max === null ? n : Math.max(max, n)
            }
        }
        return max === null ? null : Math.max(page, max)
    }

    booksUrl(param, page) {
        const p = page - 1
        let url = `${BASE}/books`
        const qs = []
        if (param) qs.push(param)
        if (p > 0) qs.push(`page=${p}`)
        if (qs.length) url += "?" + qs.join("&")
        return url
    }

    explore = [{
        title: "肉漫屋",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.booksUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "肉漫屋",
        parts: [{
            name: "狀態",
            type: "fixed",
            categories: ["全部漫畫", "連載中", "已完結"],
            categoryParams: ["", "continued=true", "continued=false"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const doc = await getHtml(this.booksUrl(param || "", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const doc = await getHtml(`${BASE}/search?term=${encodeURIComponent(keyword)}`)
            return { comics: this.parseList(doc), maxPage: null }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const body = await getRaw(url)
            const doc = new HtmlDocument(body)
            const tags = {}
            const author = body.match(/author:"([^"]+)"/)?.[1]
            if (author) tags["作者"] = [author]
            const region = body.match(/region:"([^"]+)"/)?.[1]
            if (region) tags["地區"] = [region]
            const continued = /continued:!0/.test(body) ? "連載中" : (/continued:!1/.test(body) ? "已完結" : "")
            if (continued) tags["狀態"] = [continued]
            const tagArr = body.match(/tags:\$R\[\d+\]=(\[[^\]]*\])/)?.[1]
            if (tagArr) {
                try {
                    const arr = JSON.parse(tagArr.replace(/\\"/g, '"')).filter(x => typeof x === "string")
                    if (arr.length) tags["標籤"] = arr
                } catch (e) { /* 忽略标签解析失败 */ }
            }
            const chapters = new Map()
            for (const a of doc.querySelectorAll(".site-chapters a.site-chapter-link")) {
                const href = a.attributes["href"]
                if (href) chapters.set(abs(href), (a.querySelector("span")?.text || a.text || "").trim())
            }
            const og = doc.querySelector('meta[property="og:image"]')
            const coverImg = doc.querySelector(".site-book-cover img") || doc.querySelector(".site-comic-cover img")
            return new ComicDetails({
                title: doc.querySelector("h1")?.text?.trim(),
                cover: abs(og?.attributes["content"] || coverImg?.attributes["src"]),
                description: doc.querySelector('meta[name="description"]')?.attributes["content"] || "",
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const body = await getRaw(epId || comicId)
            const m = body.match(/imagePaths:\$R\[\d+\]=(\[[^\]]*\])/)
            if (!m) throw "这一话没找到图片数据（站点结构可能变了）"
            const images = JSON.parse(m[1].replace(/\\\//g, "/"))
                .filter(u => typeof u === "string" && /^https?:\/\//.test(u))
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["rouman5.com"],
            linkToId: (url) => /^https:\/\/rouman5\.com\/books\/[a-z0-9]+$/.test(url) ? url : null,
        },
    }
}
