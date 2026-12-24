/** YesPornPics（yespornpics.com）Venera 漫画源
 * 图集站：每个图集 = 一本单章漫画，图集内的照片就是章节页。
 * 列表 /sex/<分类|模特|图集slug>，分页 /sex/<slug>/<页码>，首页分页 /sex/<页码>；
 * 搜索 /search.php?model=关键词 会重定向到 /sex/<slug> 列表；
 * 图集页 .jpeg 锚点 href 即原图。
 */

const BASE = "https://yespornpics.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}

// 首页侧栏「hot porn category」两组分类（名称与 slug 一一对应，抄自站点首页）
const CATEGORY_NAMES = ["Hardcore", "Ass", "Blowjob", "Big Tits", "Pussy", "Brunette", "Panties", "Blonde", "Spreading", "Babe", "Lingerie", "Milf", "Shaved", "Pornstars", "Close Up", "Legs", "Amateurs", "High Heels", "Cumshot", "Stockings", "Tits", "Masturbation", "Nipples", "Beautiful", "Clothed", "Anal", "Mature", "Tiny Tits", "Ass Fucking", "Outdoor", "Skirt", "Cowgirl", "European", "Pussy Licking", "Cumshots", "Pornstar", "Undressing", "Facial", "Brunettes", "Tattoo", "Reality", "Handjob", "Lesbians", "Dildo", "Big Cock", "Asian", "Softcore", "Real Tits", "Petite", "Toys Masturbation", "Interracial", "Upskirt", "Kissing", "Housewives", "Nice Ass", "Threesome", "Cum In Mouth", "Shorts", "Oral Sex", "Fingering", "Redhead", "Black", "Girl Next Door", "Bdsm", "Bikini"]
const CATEGORY_SLUGS = ["hardcore", "ass", "blowjob", "big-tits", "pussy", "brunette", "panties", "blonde", "spreading", "babe", "lingerie", "milf", "shaved", "pornstars", "close-up", "legs", "amateurs", "high-heels", "cumshot", "stockings", "tits", "masturbation", "nipples", "beautiful", "clothed", "anal", "mature", "tiny-tits", "ass-fucking", "outdoor", "skirt", "cowgirl", "european", "pussy-licking", "cumshots", "pornstar", "undressing", "facial", "brunettes", "tattoo", "reality", "handjob", "lesbians", "dildo", "big-cock", "asian", "softcore", "real-tits", "petite", "toys-masturbation", "interracial", "upskirt", "kissing", "housewives", "nice-ass", "threesome", "cum-in-mouth", "shorts", "oral-sex", "fingering", "redhead", "black", "girl-next-door", "bdsm", "bikini"]

function abs(u) {
    if (!u) return ""
    u = String(u).trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

function cleanTitle(t) {
    return String(t || "").replace(/^yes!\s*/i, "").replace(/\s*porn pics\s*$/i, "").trim()
}

class Yespornpics extends ComicSource {
    name = "YesPornPics"
    key = "yespornpics"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    async getDoc(url) {
        const res = await Network.get(url, HEADERS)
        if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
        return new HtmlDocument(res.body || "")
    }

    // 列表卡片：.gallery > a[title] > img
    parseList(doc) {
        const seen = new Set()
        return doc.querySelectorAll(".gallery a").map(a => {
            const href = a.attributes["href"] || ""
            if (!href.startsWith("/sex/") || seen.has(href)) return null
            seen.add(href)
            const img = a.querySelector("img")
            const title = cleanTitle(a.attributes["title"] || img?.attributes["alt"] || "")
            const cover = img?.attributes["src"] || ""
            if (!title || !cover) return null
            return new Comic({ id: abs(href), title, cover: abs(cover) })
        }).filter(Boolean)
    }

    // 分页器 .pag 里有 Next 才有下一页（End 指向 999 不是真实总页数）
    maxPageOf(doc, page) {
        const hasNext = doc.querySelectorAll(".pag a").some(a => a.text.trim() === "Next")
        return hasNext ? page + 1 : page
    }

    async loadList(url, page) {
        const doc = await this.getDoc(url)
        return { comics: this.parseList(doc), maxPage: this.maxPageOf(doc, page) }
    }

    explore = [{
        title: "Latest",
        type: "multiPageComicList",
        load: async (page) => this.loadList(page <= 1 ? BASE + "/" : `${BASE}/sex/${page}`, page),
    }]

    category = {
        title: "YesPornPics",
        parts: [{
            name: "Categories",
            type: "fixed",
            categories: CATEGORY_NAMES,
            categoryParams: CATEGORY_SLUGS,
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) =>
            this.loadList(page <= 1 ? `${BASE}/sex/${param}` : `${BASE}/sex/${param}/${page}`, page),
    }

    // 搜索：站点按模特/关键词 slug 跳转到 /sex/<slug> 列表
    search = {
        load: async (keyword, options, page) => {
            if (page <= 1) {
                return this.loadList(`${BASE}/search.php?model=${encodeURIComponent(keyword)}`, page)
            }
            const slug = keyword.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
            return this.loadList(`${BASE}/sex/${slug}/${page}`, page)
        },
        optionList: [],
    }

    galleryImages(doc) {
        const seen = new Set()
        const out = []
        // 桌面模板 .jpeg，移动模板 .azmobile，锚点 href 都是原图
        for (const a of doc.querySelectorAll(".jpeg a, .azmobile a")) {
            const href = abs(a.attributes["href"] || "")
            if (href && /\.jpe?g($|\?)/i.test(href) && !seen.has(href)) {
                seen.add(href)
                out.push(href)
            }
        }
        return out
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await this.getDoc(url)
            const title = cleanTitle((doc.querySelector("title")?.text || "").replace(/\s*yes porn pics.*$/i, ""))
                || "YesPornPics Gallery"
            const coverImg = doc.querySelectorAll("img")
                .find(img => / jpg \d+$/.test(img.attributes["alt"] || ""))
            const cover = coverImg?.attributes["src"] || ""
            const tags = {}
            const site = doc.querySelector(".gallerytags h4 a")?.text?.trim().replace(/\s*porn pics$/i, "")
            if (site) tags["Site"] = [site]
            const model = doc.querySelector(".gallerytags h5 a")?.text?.trim()
            if (model) tags["Model"] = [model]
            const cats = doc.querySelectorAll(".gallerytags h6 a").map(a => a.text.trim()).filter(Boolean)
            if (cats.length) tags["Categories"] = cats
            const count = this.galleryImages(doc).length
            const chapters = new Map([[url, count > 0 ? `${count} Photos` : "Gallery"]])
            return new ComicDetails({
                title,
                cover: abs(cover),
                description: doc.querySelector('meta[name="Description"]')?.attributes["content"]?.trim() || "",
                tags,
                chapters,
                url,
            })
        },

        loadEp: async (comicId, epId) => {
            const url = epId || comicId
            const full = url.startsWith("http") ? url : abs(url)
            const images = this.galleryImages(await this.getDoc(full))
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": comicId || BASE + "/" } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["yespornpics.com", "www.yespornpics.com"],
            linkToId: (url) => url.includes("/sex/") ? url : null,
        },
    }
}
