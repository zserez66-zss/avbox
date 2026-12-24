/** Hanman18 (hanman18.com, 禁漫天堂) 的 Venera 漫画源。
 * 列表: /list-manga, 路径分页 /list-manga/<N> (共 63 页), 排序 order_by=lastest/name/views
 * 搜索: /list-manga?search=<kw> (按标题搜索)
 * 详情: /manhwa/<id>, 章节 .chapter_box a.chapter_num 为倒序 (最新在前), 源里反转为阅读顺序
 * 阅读: /manhwa/<id>/<话序>, 图片地址在页面内联 JS 的 slides_p_path 数组里,
 *       每项是 Base64 编码的完整图片 URL, 页面自身用 atob 解码, 源里同样解码
 * 注意: 站点侧栏的 121 个标签链接 (/manga-list/<标签>) 目前全部 302 跳回首页,
 *       是站点自身的死链, 所以分类只用列表页真实可用的排序页签。
 */

const BASE = "https://hanman18.com"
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
    // 站点间歇性超时 (2026-12-24 实测), 失败自动重试一次
    let lastErr = null
    for (let i = 0; i < 2; i++) {
        try {
            const res = await Network.get(url, HEADERS)
            if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
            return res.body
        } catch (e) { lastErr = e }
    }
    throw lastErr
}

async function getHtml(url) {
    return new HtmlDocument(await getRaw(url))
}

class Hanman18 extends ComicSource {
    name = "Hanman18"
    key = "hanman18"
    version = "1.0.1"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    parseList(doc) {
        return doc.querySelectorAll(".story_item").map(e => {
            const a = e.querySelector(".story_images a") || e.querySelector(".mg_name a")
            const img = e.querySelector(".story_images img") || e.querySelector("img")
            const nameA = e.querySelector(".mg_name a")
            const chap = e.querySelector(".mg_chapter")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (nameA?.text || a?.attributes["title"] || img?.attributes["alt"] || "").trim(),
                cover: abs(img?.attributes["data-src"] || img?.attributes["data-original"] || img?.attributes["src"]),
                subTitle: (chap?.text || "").trim().replace(/\s+/g, " "),
            })
        }).filter(c => c.id && c.title)
    }

    parseMaxPage(doc, page) {
        let max = null
        for (const a of doc.querySelectorAll("a")) {
            const m = (a.attributes["href"] || "").match(/\/list-manga\/(\d+)/)
            if (m) {
                const n = parseInt(m[1])
                if (!isNaN(n)) max = max === null ? n : Math.max(max, n)
            }
        }
        return max === null ? null : Math.max(page, max)
    }

    listUrl(order, page, extra = "") {
        let url = `${BASE}/list-manga`
        if (page > 1) url += `/${page}`
        const qs = []
        if (order) qs.push(`order_by=${order}`)
        if (extra) qs.push(extra)
        if (qs.length) url += "?" + qs.join("&")
        return url
    }

    explore = [{
        title: "Hanman18",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.listUrl("lastest", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "Hanman18",
        parts: [{
            name: "漫画列表",
            type: "fixed",
            // 站点列表页真实排序页签: Latest / A-Z / Most Views
            categories: ["最新发布", "最多观看", "A-Z"],
            categoryParams: ["lastest", "views", "name"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const doc = await getHtml(this.listUrl(param || "lastest", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const doc = await getHtml(this.listUrl("", 1, `search=${encodeURIComponent(keyword)}`))
            return { comics: this.parseList(doc), maxPage: null }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const ogImg = doc.querySelector('meta[property="og:image"]')
            const ogDesc = doc.querySelector('meta[property="og:description"]')
            // 章节: 站点按最新在前排列, 反转为阅读顺序
            const links = doc.querySelectorAll(".chapter_box a.chapter_num")
            const chapters = new Map()
            for (const a of [...links].reverse()) {
                const href = a.attributes["href"]
                if (href) chapters.set(abs(href), (a.text || "").trim().replace(/\s+/g, " "))
            }
            return new ComicDetails({
                title: doc.querySelector("h1")?.text?.trim(),
                cover: abs(ogImg?.attributes["content"]),
                description: ogDesc?.attributes["content"] || "",
                tags: {},
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const body = await getRaw(epId || comicId)
            const m = body.match(/slides_p_path\s*=\s*(\[[^\]]*\])/)
            if (!m) throw "这一话没找到图片数据（站点结构可能变了）"
            const items = m[1].match(/"([^"]+)"/g) || []
            const images = items
                .map(s => s.slice(1, -1))
                .map(b64 => {
                    try { return Convert.decodeUtf8(Convert.decodeBase64(b64)) } catch (e) { return "" }
                })
                .filter(u => /^https?:\/\//.test(u))
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["hanman18.com"],
            linkToId: (url) => /^https:\/\/hanman18\.com\/manhwa\/\d+$/.test(url) ? url : null,
        },
    }
}
