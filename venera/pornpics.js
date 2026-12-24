/** PornPics（www.pornpics.com）Venera 漫画源
 * 图集站：每个图集 = 一本单章漫画，图集内的照片就是章节页。
 * 列表分页走站点自身的无限滚动 JSON 接口（offset/limit），
 * 图集页照片取 PhotoSwipe 锚点 href（1280px 原图）。
 */

const BASE = "https://www.pornpics.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}
const PAGE_SIZE = 20

// 首页分类索引（名称与 slug 一一对应，抄自站点首页导航）
const CATEGORY_NAMES = ["MILF", "Amateur", "Teen", "Thick", "Pussy", "Short Hair", "Mature", "Public", "Redhead", "Ass", "Big Tits", "Family", "Asian", "Perfect", "Mom", "Black", "Ass Fucking", "AI", "Cute", "Curvy", "Tiny Tits", "Lingerie", "Wife", "Petite", "Cumshot", "Latina", "Spreading", "Cougar", "Beautiful", "Chubby", "Homemade", "Big Cock", "Hairy", "Natural Tits", "Bikini", "POV", "Fetish", "Socks", "Pornstar", "Schoolgirl", "Old Young", "Cum In Mouth", "Girlfriend", "Threesome", "Blonde", "Close Up", "Panties", "Tall", "Sports", "Glamour", "Hardcore", "Undressing", "Saggy Tits", "PAWG", "Granny", "Facial", "Housewife", "Cosplay", "Dildo", "Sexy", "Solo", "Yoga Pants", "CFNM", "Pregnant", "Doggy Style", "Skinny", "Upskirt", "Gangbang", "Shorts", "Lesbian", "Nipples", "Creampie", "Selfie", "Cheerleader", "Voyeur", "Hentai", "Outdoor", "Stripper", "College", "Blowjob", "Glasses", "Anal", "Skirt", "Reality", "Groupsex", "Face", "Legs", "Thai", "Cum In Pussy", "Feet", "Bondage", "Centerfold", "Tattoo", "Caught", "BBW", "Flexible", "European", "Wet", "Party", "Japanese", "Ebony", "Brunette", "Interracial", "Shaved", "Stockings", "Handjob", "Gloryhole", "Babe", "Orgasm", "Masturbation", "White", "Pissing", "Pool", "BDSM", "Bukkake", "Clothed", "Missionary", "Uniform", "Cum Swapping", "Secretary", "Wedding", "Anal Gape", "Shower", "Model", "Femdom", "Seduction", "Teacher", "Thong", "Pegging", "Brazilian", "Nurse", "High Heels", "Deepthroat", "Facesitting", "Orgy", "Double Penetration", "Bath", "Non Nude", "Jeans", "Office", "Fake Tits", "Squirting", "Pussy Licking", "Strapon", "Humping", "Beach", "Ass Licking", "Tribbing", "Old Man", "Cowgirl", "Oiled", "Fisting", "Titjob", "Christmas", "Piercing", "Maid", "Latex", "Police", "SSBBW", "Pantyhose", "Gyno", "Couple", "Blowbang", "Spanking", "Ball Licking", "Smoking", "Fingering", "Kissing", "Boots", "Massage", "Footjob", "Blindfold"]
const CATEGORY_SLUGS = ["milf", "amateur", "teens", "thick", "pussy", "short-hair", "mature", "public", "redhead", "ass", "big-tits", "family", "asian", "perfect", "mom", "black", "ass-fucking", "ai", "cute", "curvy", "tiny-tits", "lingerie", "wife", "petite", "cumshot", "latina", "spreading", "cougar", "beautiful", "chubby", "homemade", "big-cock", "hairy", "natural-tits", "bikini", "pov", "fetish", "socks", "pornstar", "schoolgirl", "old-young", "cum-in-mouth", "girlfriend", "threesome", "blonde", "close-up", "panties", "tall", "sports", "glamour", "hardcore", "undressing", "saggy-tits", "pawg", "granny", "facial", "housewife", "cosplay", "dildo", "sexy", "solo", "yoga-pants", "cfnm", "pregnant", "doggystyle", "skinny", "upskirt", "gangbang", "shorts", "lesbian", "nipples", "creampie", "selfie", "cheerleader", "voyeur", "hentai", "outdoor", "stripper", "college", "blowjob", "glasses", "anal", "skirt", "reality", "groupsex", "face", "legs", "thai", "cum-in-pussy", "feet", "bondage", "centerfold", "tattoo", "caught", "bbw", "flexible", "european", "wet", "party", "japanese", "ebonies", "brunette", "interracial", "shaved", "stockings", "handjob", "gloryhole", "babe", "orgasm", "masturbation", "white", "pissing", "pool", "bdsm", "bukkake", "clothed", "missionary", "uniform", "cum-swapping", "secretary", "wedding", "anal-gape", "shower", "model", "femdom", "seduction", "teacher", "thong", "pegging", "brazilian", "nurse", "high-heels", "deepthroat", "facesitting", "orgy", "double-penetration", "bath", "non-nude", "jeans", "office", "fake-tits", "squirting", "pussy-licking", "strapon", "humping", "beach", "ass-licking", "tribbing", "old-man", "cowgirl", "oiled", "fisting", "titjob", "christmas", "piercing", "maid", "latex", "police", "ssbbw", "pantyhose", "gyno", "couple", "blowbang", "spanking", "ball-licking", "smoking", "fingering", "kissing", "boots", "massage", "footjob", "blindfold"]

function abs(u) {
    if (!u) return ""
    u = String(u).trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

class Pornpics extends ComicSource {
    name = "PornPics"
    key = "pornpics"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    _sortMeta = {}

    // ---------- 基础请求 ----------
    async getText(url) {
        // 站点会随机返回「Age Verification Required」墙页面（整页无内容），
        // 浏览器里刷新即可，这里同样重试几次；连试不过就明确报错
        for (let i = 0; i < 3; i++) {
            const res = await Network.get(url, HEADERS)
            if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
            const body = res.body || ""
            if (body.includes("<title>Age Verification Required")) continue
            return body
        }
        throw "站点连续返回年龄验证页面，请稍后重试"
    }

    async getDoc(url) {
        return new HtmlDocument(await this.getText(url))
    }

    async getJson(url) {
        const body = await this.getText(url)
        const data = JSON.parse(body)
        if (!Array.isArray(data)) throw `接口返回异常: ${url}`
        return data
    }

    // ---------- 列表解析 ----------
    // gallery URL 的 slug 还原成标题（排序页卡片 img 的 alt 是空的，只能用这个）
    slugTitle(gurl) {
        const slug = String(gurl || "").replace(/\/+$/, "").split("/").pop() || ""
        const t = slug.replace(/-\d+$/, "").replace(/-/g, " ").trim()
        return t ? t.charAt(0).toUpperCase() + t.slice(1) : ""
    }

    // SSR 列表页：#tiles 内的图集卡片
    parseHtmlList(doc) {
        return doc.querySelectorAll("#tiles li.thumbwook a.rel-link").map(a => {
            const href = a.attributes["href"] || ""
            if (!href.includes("/galleries/")) return null
            const img = a.querySelector("img")
            let cover = img?.attributes["data-src"] || ""
            if (!cover || cover.includes("1px.png")) cover = img?.attributes["src"] || cover
            const title = (img?.attributes["alt"] || "").trim() || this.slugTitle(href)
            if (!title) return null
            return new Comic({ id: abs(href), title, cover: abs(cover) })
        }).filter(c => c && c.id && c.cover)
    }

    // 无限滚动 JSON 条目：desc 是标题（末尾可能拼了 gid，去掉），空 desc 时用 slug 还原
    dtoToComic(d) {
        const gurl = d?.g_url || ""
        if (!gurl) return null
        let title = String(d.desc || "").trim()
        const gid = String(d.gid || "")
        if (gid && title.endsWith(" " + gid)) title = title.slice(0, title.length - gid.length - 1).trim()
        if (!title) title = this.slugTitle(gurl)
        const cover = d.t_url_460 || d.t_url || ""
        if (!title || !cover) return null
        return new Comic({ id: abs(gurl), title, cover: abs(cover) })
    }

    jsonToComics(arr) {
        return arr.map(d => this.dtoToComic(d)).filter(Boolean)
    }

    maxPageOf(items, page) {
        return items.length >= PAGE_SIZE ? page + 1 : page
    }

    // 分类页：/slug/ ，第1页 SSR，之后走同路径 offset/limit JSON
    async loadCategory(slug, page) {
        if (page <= 1) {
            const doc = await this.getDoc(`${BASE}/${slug}/`)
            const comics = this.parseHtmlList(doc)
            return { comics, maxPage: this.maxPageOf(comics, page) }
        }
        const offset = (page - 1) * PAGE_SIZE
        const arr = await this.getJson(`${BASE}/${slug}/?offset=${offset}&limit=${PAGE_SIZE}`)
        const comics = this.jsonToComics(arr)
        return { comics, maxPage: this.maxPageOf(comics, page) }
    }

    // 排序页：/popular/ /recent/ /rating/ /likes/ ，第1页 SSR，
    // 之后走 /popular/api/galleries/list/（category_id、period 从页面全局变量读）
    async loadSort(path, page) {
        if (page <= 1) {
            const doc = await this.getDoc(BASE + path)
            const comics = this.parseHtmlList(doc)
            return { comics, maxPage: this.maxPageOf(comics, page) }
        }
        let meta = this._sortMeta[path]
        if (!meta) {
            const body = await this.getText(BASE + path)
            const cid = /P_CID\s*=\s*"(\d+)"/.exec(body)?.[1]
            const per = /PP_PERIOD\s*=\s*"(\d+)"/.exec(body)?.[1]
            if (!cid) throw `无法读取栏目参数: ${path}`
            meta = { cid, per: per || "0" }
            this._sortMeta[path] = meta
        }
        const offset = (page - 1) * PAGE_SIZE
        const url = `${BASE}/popular/api/galleries/list/?offset=${offset}&limit=${PAGE_SIZE}&lang=en&category_id=${meta.cid}&period=${meta.per}&orientation=0`
        const comics = this.jsonToComics(await this.getJson(url))
        return { comics, maxPage: this.maxPageOf(comics, page) }
    }

    // ---------- 探索 ----------
    explore = [
        { title: "Popular", type: "multiPageComicList", load: async (page) => this.loadSort("/popular/", page) },
        { title: "Recent", type: "multiPageComicList", load: async (page) => this.loadSort("/recent/", page) },
        { title: "Top Rated", type: "multiPageComicList", load: async (page) => this.loadSort("/rating/", page) },
        { title: "Most Liked", type: "multiPageComicList", load: async (page) => this.loadSort("/likes/", page) },
    ]

    // ---------- 分类 ----------
    category = {
        title: "PornPics",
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
        load: async (category, param, options, page) => this.loadCategory(param, page),
    }

    // ---------- 搜索：/search/srch.php?q= ，全部页都是 offset/limit JSON ----------
    search = {
        load: async (keyword, options, page) => {
            const offset = (page - 1) * PAGE_SIZE
            const url = `${BASE}/search/srch.php?q=${encodeURIComponent(keyword)}&offset=${offset}&limit=${PAGE_SIZE}`
            const comics = this.jsonToComics(await this.getJson(url))
            return { comics, maxPage: this.maxPageOf(comics, page) }
        },
        optionList: [],
    }

    // ---------- 详情与阅读 ----------
    // 图集照片：#tiles 中 PhotoSwipe 锚点 href 即 1280px 原图，按页面顺序
    galleryImages(doc) {
        const seen = new Set()
        const out = []
        for (const a of doc.querySelectorAll("#tiles li.thumbwook a.rel-link")) {
            const href = a.attributes["href"] || ""
            if (href.includes("cdni.pornpics.com") && href.includes("/1280/") && !seen.has(href)) {
                seen.add(href)
                out.push(abs(href))
            }
        }
        return out
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await this.getDoc(url)
            const title = doc.querySelector("h1")?.text?.trim() || "PornPics Gallery"
            // 封面取第一张 /460/ 缩略图，跳过 /av/ 广告占位图
            let cover = ""
            for (const img of doc.querySelectorAll("#tiles li.thumbwook img")) {
                const u = img.attributes["data-src"] || img.attributes["src"] || ""
                if (u.includes("/460/")) { cover = u; break }
                if (!cover && u && !u.includes("1px.png") && !u.includes("/av/")) cover = u
            }
            const desc = doc.querySelector('meta[name="description"]')?.attributes["content"]?.trim() || ""
            const tags = {}
            for (const item of doc.querySelectorAll(".gallery-info__item")) {
                const label = (item.querySelector(".gallery-info__title")?.text || "").trim().replace(/:$/, "")
                if (!label) continue
                const values = item.querySelectorAll("a span").map(s => s.text.trim()).filter(Boolean)
                if (values.length) tags[label] = values
            }
            const count = this.galleryImages(doc).length
            const chapters = new Map([[url, count > 0 ? `${count} Photos` : "Gallery"]])
            return new ComicDetails({
                title,
                cover: abs(cover),
                description: desc,
                tags,
                chapters,
                url,
            })
        },

        loadEp: async (comicId, epId) => {
            const url = epId || comicId
            const full = url.startsWith("http") ? url : abs(url)
            let images = this.galleryImages(await this.getDoc(full))
            if (!images.length) {
                // 站点偶发返回缩水版页面（只有广告位），重取一次
                images = this.galleryImages(await this.getDoc(full))
            }
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": comicId || BASE + "/" } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["www.pornpics.com"],
            linkToId: (url) => url.includes("/galleries/") ? url : null,
        },
    }
}
