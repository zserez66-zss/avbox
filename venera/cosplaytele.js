/** Cosplaytele (WordPress / Flatsome) 的 Venera 漫画源。
 * 列表: 首页与 /category/<slug>/ 归档页, 卡片 .post-item, 分页 /page/N/ (全站 475 页)
 * 搜索: WordPress 原生 /?s=<kw>, 翻页 /page/N/?s=<kw>
 * 详情: 单图集 = 一个章节; 图片在 .gallery .gallery-item 里, <a href> 是原图
 */

const BASE = "https://cosplaytele.com"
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
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

class Cosplaytele extends ComicSource {
    name = "Cosplaytele"
    key = "cosplaytele"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表卡片解析：首页/归档/搜索共用 ----------
    parseList(doc) {
        const seen = new Set()
        return doc.querySelectorAll(".post-item").map(e => {
            const a = e.querySelector(".box-image a") || e.querySelector("a")
            const img = e.querySelector(".box-image img") || e.querySelector("img")
            const href = a?.attributes["href"] || ""
            const titleEl = e.querySelector(".post-title a") || e.querySelector(".post-title")
            const title = (titleEl?.text || a?.attributes["aria-label"] || "").trim()
            return new Comic({
                id: abs(href),
                title,
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: "",
            })
        }).filter(c => {
            // 站点会把一篇帖子重复渲染一次（置顶/精选位），按 id 去重
            if (!c.id || !c.title || !c.id.includes("cosplaytele.com") || /广告|推广/.test(c.title)) return false
            if (seen.has(c.id)) return false
            seen.add(c.id)
            return true
        })
    }

    parseMaxPage(doc, page) {
        let max = null
        for (const a of doc.querySelectorAll("a")) {
            const href = a.attributes["href"] || ""
            const m = href.match(/\/page\/(\d+)\//)
            if (m) {
                const n = parseInt(m[1])
                if (!isNaN(n)) max = max === null ? n : Math.max(max, n)
            }
        }
        return max === null ? null : Math.max(page, max)
    }

    pageUrl(param, page) {
        // param 形如 ""(全部) / "category/cosplay/" / "24-hours/"
        if (page <= 1) return `${BASE}/${param}`
        return `${BASE}/${param}page/${page}/`
    }

    explore = [{
        title: "Cosplaytele",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.pageUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "Cosplaytele",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["全部", "Cosplay", "Cosplay Ero", "Cosplay Nude", "Video Cosplay", "热门·24小时", "热门·3天", "热门·7天"],
            categoryParams: ["", "category/cosplay/", "category/cosplay-ero/", "category/cosplay-nudee/", "category/video-cosplayyy/", "24-hours/", "3-day/", "7-day/"],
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
            const kw = encodeURIComponent(keyword)
            const url = page <= 1 ? `${BASE}/?s=${kw}` : `${BASE}/page/${page}/?s=${kw}`
            const doc = await getHtml(url)
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            const cats = doc.querySelectorAll('a[href*="/category/"]').map(a => a.text.trim()).filter(Boolean)
            if (cats.length) tags["分类"] = [...new Set(cats)]
            const tagnames = doc.querySelectorAll('a[href*="/tag/"]').map(a => a.text.trim()).filter(Boolean)
            if (tagnames.length) tags["标签"] = [...new Set(tagnames)]
            const firstImg = doc.querySelector(".gallery .gallery-item img")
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
            const doc = await getHtml(epId || comicId)
            const seen = new Set()
            const images = []
            for (const fig of doc.querySelectorAll(".gallery .gallery-item")) {
                const a = fig.querySelector("a")
                const img = fig.querySelector("img")
                const u = abs(a?.attributes["href"] || img?.attributes["src"])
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
            domains: ["cosplaytele.com"],
            linkToId: (url) => /^https:\/\/cosplaytele\.com\/[a-z0-9\-]+\/$/.test(url) ? url : null,
        },
    }
}
