/** 鸟鸟韩漫 nnhanman.xyz 的 Venera 漫画源。
 * 列表: /comics/<分类>/ob/time/st/all, 分页 /page/N; 卡片 a.ImgA (封面 thumb.niaopic.com)
 * 分类段直接是中文名 (全部/正妹/恋爱/...), 来自站点 /comics 页的真实筛选栏
 * 搜索: /catalog.php?key=<kw>
 * 详情: 章节在 #mh-chapter-list-ol-0, 站点是倒序 (最新在前), 源里反转为阅读顺序
 * 阅读: 章节页 <img data-src> 直出 (img.nnpic.xyz)
 */

const BASE = "https://nnhanman.xyz"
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

async function getHtml(url) {
    // 站点间歇性超时 (2026-12-24 实测), 失败自动重试一次
    let lastErr = null
    for (let i = 0; i < 2; i++) {
        try {
            const res = await Network.get(url, HEADERS)
            if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
            return new HtmlDocument(res.body)
        } catch (e) { lastErr = e }
    }
    throw lastErr
}

class NnHanman extends ComicSource {
    name = "鸟鸟韩漫"
    key = "nnhanman"
    version = "1.0.1"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    parseList(doc) {
        const seen = new Set()
        const out = []
        for (const a of doc.querySelectorAll("a.ImgA")) {
            const id = abs(a.attributes["href"] || "")
            if (!id || seen.has(id)) continue
            seen.add(id)
            const img = a.querySelector("img")
            let sub = ""
            try {
                const li = a.parentElement
                const info = li ? li.querySelector(".info") : null
                sub = (info?.text || "").trim().replace(/\s+/g, " ")
            } catch (e) { /* 忽略 */ }
            out.push(new Comic({
                id,
                title: (a.attributes["title"] || img?.attributes["alt"] || "").trim(),
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: sub,
            }))
        }
        return out.filter(c => c.title)
    }

    parseMaxPage(doc, page) {
        let max = null
        for (const a of doc.querySelectorAll("a")) {
            const m = (a.attributes["href"] || "").match(/\/page\/(\d+)/)
            if (m) {
                const n = parseInt(m[1])
                if (!isNaN(n)) max = max === null ? n : Math.max(max, n)
            }
        }
        return max === null ? null : Math.max(page, max)
    }

    listUrl(param, page) {
        const seg = encodeURIComponent(param || "all")
        let url = `${BASE}/comics/${seg}/ob/time/st/all`
        if (page > 1) url += `/page/${page}`
        return url
    }

    explore = [{
        title: "鸟鸟韩漫",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.listUrl("all", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "鸟鸟韩漫",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["全部", "正妹", "恋爱", "出版漫画", "肉慾", "浪漫", "大尺度", "巨乳", "有夫之婦", "女大生", "狗血劇", "同居", "好友", "調教", "动作", "後宮", "不倫", "3D", "校園", "耽美", "日漫"],
            categoryParams: ["all", "正妹", "恋爱", "出版漫画", "肉慾", "浪漫", "大尺度", "巨乳", "有夫之婦", "女大生", "狗血劇", "同居", "好友", "調教", "动作", "後宮", "不倫", "3D", "校園", "耽美", "日漫"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const doc = await getHtml(this.listUrl(param || "all", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            if (page > 1) return { comics: [], maxPage: null }
            const doc = await getHtml(`${BASE}/catalog.php?key=${encodeURIComponent(keyword)}`)
            return { comics: this.parseList(doc), maxPage: null }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            // 作者: .sub_r 里第一个不含链接的 p.txtItme
            let author = ""
            for (const p of doc.querySelectorAll(".sub_r p.txtItme")) {
                if (!p.querySelector("a")) {
                    author = p.text.trim()
                    break
                }
            }
            if (author) tags["作者"] = [author]
            const genres = doc.querySelectorAll('.sub_r p.txtItme a')
                .map(a => a.text.trim()).filter(Boolean)
            if (genres.length) tags["标签"] = [...new Set(genres)]
            const status = (doc.querySelector(".sub_r span.date")?.text || "").trim().split(/\s+/)[0]
            if (status) tags["状态"] = [status]
            // 章节: 站点倒序 -> 反转为阅读顺序
            const eps = []
            for (const a of doc.querySelectorAll("#mh-chapter-list-ol-0 li a, ul.Drama li a")) {
                const href = a.attributes["href"]
                if (href && href.includes("/chapter-")) {
                    eps.push([abs(href), (a.querySelector("span")?.text || a.text || "").trim()])
                }
            }
            eps.reverse()
            const chapters = new Map(eps)
            const coverImg = doc.querySelector("#Cover img")
            const h1 = (doc.querySelector(".sub_r h1")?.text || doc.querySelector("h1")?.text || "").trim()
            return new ComicDetails({
                title: h1.replace(/^《|》$/g, ""),
                cover: abs(coverImg?.attributes["src"]),
                description: (doc.querySelector("p.txtDesc")?.text || "").trim().replace(/^介绍\s*[:：]\s*/, ""),
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const doc = await getHtml(epId || comicId)
            const images = doc.querySelectorAll("img[data-src]")
                .map(img => abs(img.attributes["data-src"]))
                .filter(u => u.includes("/upload"))
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["nnhanman.xyz"],
            linkToId: (url) => /^https:\/\/nnhanman\.xyz\/comic\/[a-z0-9\-]+\.html$/.test(url) ? url : null,
        },
    }
}
