/** Elite Babes（www.elitebabes.com）Venera 漫画源
 * 图集站：每个图集 = 一本单章漫画，图集内的照片就是章节页。
 * 列表分页走站点自身的无限滚动接口 /gridapi/?content=updates&sort=<排序>&mpage=<页>
 * （每页 20 个图集，返回 HTML 片段）；分类 /tag/<slug>/ 页内嵌了带 tag id 的
 * gridapi 地址，先读出来再翻页；搜索 /search/post/<关键词>/（每页 100 个）。
 * 图集页照片取 data-fancybox 锚点 href（1200/1800px 原图）。
 */

const BASE = "https://www.elitebabes.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}

// /tags/ 页 Categories 清单（名称与 slug 一一对应）
const CATEGORY_NAMES = ["Anal", "Arab", "Asian", "Asshole", "Athletic", "Babe", "BBC", "BDSM", "Beach", "Big Ass", "Big Cock", "Big Tits", "Bikini", "Black", "Black Hair", "Blonde", "Blowjob", "Bondage", "Boots", "Bottomless", "Braces", "British", "Brunette", "Butt Plug", "Cameltoe", "Chinese", "Chubby", "Cosplay", "Cougar", "Creampie", "Cum In Mouth", "Cumshot", "Curvy", "Cute", "Deepthroat", "Dildo", "Doggy Style", "Double Penetration", "Dress", "Facesitting", "Facial", "Feet", "Femdom", "Fisting", "Fitness", "Footjob", "Freckles", "French", "German", "Gilf", "Glasses", "Goth", "Group", "Gym", "Hairy Pussy", "Handjob", "High Heels", "Indian", "Interracial", "Japanese", "Jeans", "Korean", "Latex", "Latina", "Leather", "Leggings", "Legs", "Lesbian", "Lingerie", "Massage", "Masturbation", "Mature", "MILF", "Natural Blonde", "Nurse", "Office", "Oiled", "Outdoor", "Pale", "Panties", "Pantyhose", "PAWG", "Petite", "Pissing", "Pool", "Pornstar", "Pregnant", "Public", "Pussy", "Pussy Licking", "Redhead", "Russian", "Secretary", "Selfie", "Sex", "Sex Toys", "Short Hair", "Shorts", "Shower", "Skinny", "Skirt", "Small Tits", "Socks", "Stockings", "Tall", "Tan Lines", "Tanned", "Tattoo", "Teacher", "Thai", "Thick", "Thong", "Threesome", "Toes", "Upskirt", "Wet", "Yoga Pants"]
const CATEGORY_SLUGS = ["anal", "arab", "asian", "asshole", "athletic", "babe", "bbc", "bdsm", "beach", "big-ass", "big-cock", "tits", "bikini", "black", "black-hair", "blonde", "blowjob", "bondage", "boots", "bottomless", "braces", "british", "brunette", "butt-plug", "cameltoe", "chinese", "chubby", "cosplay", "cougar", "creampie", "cum-in-mouth", "cumshot", "curvy", "cute", "deepthroat", "dildo", "doggy-style", "double-penetration", "dress", "facesitting", "facial", "feet", "femdom", "fisting", "fitness", "footjob", "freckles", "french", "german", "gilf", "glasses", "goth", "group", "gym", "hairy-pussy", "handjob", "high-heels", "indian", "interracial", "japanese", "jeans", "korean", "latex", "latina", "leather", "leggings", "legs", "lesbian", "lingerie", "massage", "masturbation", "mature", "milf", "natural-blonde", "nurse", "office", "oiled", "outdoor", "pale", "panties", "pantyhose", "pawg", "petite", "pissing", "pool", "pornstar", "pregnant", "public", "pussy", "pussy-licking", "redhead", "russian", "secretary", "selfie", "sex", "sex-toys", "short-hair", "shorts", "shower", "skinny", "skirt", "small-tits", "socks", "stockings", "tall", "tan-lines", "tanned", "tattoo", "teacher", "thai", "thick", "thong", "threesome", "toes", "upskirt", "wet", "yoga-pants"]

function abs(u) {
    if (!u) return ""
    u = String(u).trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

class EliteBabes extends ComicSource {
    name = "Elite Babes"
    key = "elite_babes"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    _tagApi = {}

    async getText(url) {
        const res = await Network.get(url, HEADERS)
        if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
        return res.body || ""
    }

    async getDoc(url) {
        return new HtmlDocument(await this.getText(url))
    }

    // 列表卡片：.list-gallery li 内的图集锚点（单段路径 + title + img）
    parseList(doc) {
        const seen = new Set()
        return doc.querySelectorAll(".list-gallery li a[title]").map(a => {
            const href = a.attributes["href"] || ""
            const m = /^https:\/\/www\.elitebabes\.com\/([a-z0-9-]+)\/$/.exec(href)
            if (!m || seen.has(href)) return null
            const img = a.querySelector("img")
            if (!img) return null
            seen.add(href)
            const title = (a.attributes["title"] || img.attributes["alt"] || "").trim()
            let cover = img.attributes["src"] || ""
            cover = cover.replace(/_masonry_400\.jpg$/, "_masonry_800.jpg")
            if (!title || !cover) return null
            return new Comic({ id: href, title, cover: abs(cover) })
        }).filter(Boolean)
    }

    // gridapi 返回 <li> 片段，包一层 ul 再解析
    async loadGrid(apiUrl, page) {
        const body = await this.getText(`${apiUrl}&mpage=${page}`)
        if (body.trim() === "no more posts") return { comics: [], maxPage: page }
        const doc = new HtmlDocument(`<ul class="list-gallery">${body}</ul>`)
        const comics = this.parseList(doc)
        return { comics, maxPage: comics.length >= 10 ? page + 1 : page }
    }

    explore = [
        { title: "Newest", type: "multiPageComicList", load: async (page) => this.loadGrid(`${BASE}/gridapi/?content=updates&sort=newest`, page) },
        { title: "Popular", type: "multiPageComicList", load: async (page) => this.loadGrid(`${BASE}/gridapi/?content=updates&sort=popular`, page) },
        { title: "Trending", type: "multiPageComicList", load: async (page) => this.loadGrid(`${BASE}/gridapi/?content=updates&sort=trending`, page) },
    ]

    category = {
        title: "Elite Babes",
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
        load: async (category, param, options, page) => {
            let apiUrl = this._tagApi[param]
            if (!apiUrl) {
                const body = await this.getText(`${BASE}/tag/${param}/`)
                apiUrl = /apiUrl\s*=\s*'([^']+gridapi[^']*)'/.exec(body)?.[1]
                if (!apiUrl) throw `无法读取分类接口: ${param}`
                this._tagApi[param] = apiUrl
            }
            return this.loadGrid(apiUrl, page)
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const kw = encodeURIComponent(keyword.trim())
            const url = page <= 1
                ? `${BASE}/search/post/${kw}/`
                : `${BASE}/search/post/${kw}/mpage/${page}/`
            const comics = this.parseList(await this.getDoc(url))
            return { comics, maxPage: comics.length >= 50 ? page + 1 : page }
        },
        optionList: [],
    }

    galleryImages(doc) {
        const seen = new Set()
        const out = []
        for (const a of doc.querySelectorAll(".list-gallery.static.css a, a[data-fancybox]")) {
            const href = abs(a.attributes["href"] || "")
            if (href.includes("cdn.elitebabes.com") && /\.jpe?g($|\?)/i.test(href) && !seen.has(href)) {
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
            const title = doc.querySelector("h1")?.text?.trim() || "Elite Babes Gallery"
            const firstImg = doc.querySelector(".list-gallery.static.css img, a[data-fancybox] img")
            const cover = (firstImg?.attributes["src"] || "").replace(/_w400\.jpg$/, "_w800.jpg")
            const tags = {}
            const models = doc.querySelectorAll('a[href*="/model/"]').map(a => a.text.trim()).filter(Boolean)
            if (models.length) tags["Model"] = [...new Set(models)]
            const cats = doc.querySelectorAll(".visible-tag, .hidden-tag").map(a => a.text.trim()).filter(Boolean)
            if (cats.length) tags["Categories"] = [...new Set(cats)]
            const count = this.galleryImages(doc).length
            const chapters = new Map([[url, count > 0 ? `${count} Photos` : "Gallery"]])
            return new ComicDetails({
                title,
                cover: abs(cover),
                description: doc.querySelector('meta[name="description"]')?.attributes["content"]?.trim() || "",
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
            domains: ["www.elitebabes.com"],
            linkToId: (url) => /^https:\/\/www\.elitebabes\.com\/[a-z0-9-]+\/$/.test(url) ? url : null,
        },
    }
}
