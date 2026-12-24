/** Xiutaku 秀人集 (Mitaku/Joomla 图集站, 与 Kiutaku 同引擎) 的 Venera 漫画源。
 * 列表: .items-row 卡片, 分页偏移量 ?start=N (每页 20 条); 品牌 /brand/<id>, 热门 /hot
 * 搜索: /?search=<kw>&start=N
 * 详情: 单图集 = 一个章节; 正文 .article-fulltext 每页 20 图, 图集自身 ?page=N 子页拼齐
 * 图片托管 i.xiutaku.com, 无防盗链 (带 Referer 亦可)
 */

const BASE = "https://xiutaku.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}
const PER_PAGE = 20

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

class Xiutaku extends ComicSource {
    name = "Xiutaku"
    key = "xiutaku"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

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
            const m = (a.attributes["href"] || "").match(/[?&]start=(\d+)/)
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
        return `${BASE}${path}?start=${start}${extra}`
    }

    explore = [{
        title: "Xiutaku",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.listUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "Xiutaku",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["最新", "热门", "XiuRen秀人网", "XiaoYu画语界", "YouMi尤蜜荟", "Imiss爱蜜社", "MyGirl美媛馆", "MFStar模范学院", "HuaYang花漾", "FeiLin嗲囡囡", "MiStar魅妍社", "XingYan星颜社", "MiiTao蜜桃社", "DKGirl御女郎"],
            categoryParams: ["", "hot", "brand/1", "brand/23", "brand/17", "brand/5", "brand/4", "brand/2", "brand/21", "brand/10", "brand/3", "brand/22", "brand/9", "brand/15"],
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
            const tagnames = doc.querySelectorAll(".article-tags a.tag").map(a => a.text.trim().replace(/^#/, "")).filter(Boolean)
            if (tagnames.length) tags["标签"] = [...new Set(tagnames)]
            const firstImg = doc.querySelector(".article-fulltext img")
            const chapters = new Map()
            chapters.set(url, "图集")
            return new ComicDetails({
                title: doc.querySelector("h1")?.text?.trim(),
                cover: abs(firstImg?.attributes["src"]),
                description: doc.querySelectorAll(".article-info").map(e => e.text.trim()).sort((a, b) => b.length - a.length)[0] || "",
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
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["xiutaku.com"],
            linkToId: (url) => /^https:\/\/xiutaku\.com\/\d+$/.test(url) ? url : null,
        },
    }
}
