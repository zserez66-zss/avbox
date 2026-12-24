/** MissKon (WordPress / Sahifa) 的 Venera 漫画源。
 * 列表: .post-listing article.item-list 卡片, 分页 /page/N/ (分页器只给窗口页码, maxPage 返回 null 持续加载)
 * 分类: /tag/<slug>/ 与 /top3/ /top7/ /top30/ /top60/ /top-year/
 * 搜索: WordPress 原生 /?s=<kw>, 翻页 /page/N/?s=<kw>
 * 详情: 单图集 = 一个章节; 正文 .entry 内 img.aligncenter 的 data-src 为预览图,
 *       图集自身还有 /2/ /3/ 子页, loadEp 拼齐所有子页 (整套原图在站外下载链接, 源只取页面公开预览图)
 * 年龄门为前端遮罩, HTML 本身公开可取, 无需登录
 */

const BASE = "https://misskon.com"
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

function imgUrl(img) {
    if (!img) return ""
    const ds = img.attributes["data-src"]
    if (ds && !ds.startsWith("data:")) return abs(ds)
    const src = img.attributes["src"]
    if (src && !src.startsWith("data:")) return abs(src)
    return ""
}

async function getHtml(url) {
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

class MissKon extends ComicSource {
    name = "MissKon"
    key = "misskon"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    parseList(doc) {
        const seen = new Set()
        return doc.querySelectorAll(".post-listing article.item-list").map(e => {
            const a = e.querySelector(".post-box-title a") || e.querySelector(".post-thumbnail a")
            const img = e.querySelector(".post-thumbnail img")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (a?.text || "").trim(),
                cover: imgUrl(img),
                subTitle: "",
            })
        }).filter(c => {
            if (!c.id || !c.title || !c.id.includes("misskon.com")) return false
            if (seen.has(c.id)) return false
            seen.add(c.id)
            return true
        })
    }

    parseMaxPage(doc, page) {
        // Sahifa 分页器只渲染当前页附近窗口 + "...", 读不到总页数;
        // 有下一页链接就返回 null 让 App 持续加载, 没有则停在当前页
        const hasNext = doc.querySelectorAll(".pagination a").some(a => /\/page\/\d+\//.test(a.attributes["href"] || ""))
        return hasNext ? null : page
    }

    pageUrl(param, page) {
        if (page <= 1) return `${BASE}/${param}`
        return `${BASE}/${param}page/${page}/`
    }

    explore = [{
        title: "MissKon",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.pageUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "MissKon",
        parts: [{
            name: "分类",
            type: "fixed",
            categories: ["全部", "Cosplay", "Top 3天", "Top 7天", "Top 30天", "Top 60天", "Top 年榜", "Byoru", "Bimilstory", "DJAWA", "Loozy", "BLUECAKE", "JVID"],
            categoryParams: ["", "tag/cosplay/", "top3/", "top7/", "top30/", "top60/", "top-year/", "tag/byoru/", "tag/bimilstory/", "tag/djawa/", "tag/loozy/", "tag/bluecake/", "tag/jvid/"],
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
            const tagnames = doc.querySelectorAll(".post-tag a").map(a => a.text.trim()).filter(Boolean)
            if (tagnames.length) tags["标签"] = [...new Set(tagnames)]
            const firstImg = doc.querySelector(".entry img.aligncenter")
            const chapters = new Map()
            chapters.set(url, "图集")
            return new ComicDetails({
                title: doc.querySelector("h1.post-title")?.text?.trim() || doc.querySelector("h1")?.text?.trim(),
                cover: imgUrl(firstImg),
                description: "",
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const base = (epId || comicId).replace(/\/?$/, "/")
            const images = []
            const seen = new Set()
            const collect = (doc) => {
                for (const img of doc.querySelectorAll(".entry img.aligncenter")) {
                    const u = imgUrl(img)
                    if (u && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(u) && !seen.has(u)) {
                        seen.add(u)
                        images.push(u)
                    }
                }
            }
            const first = await getHtml(base)
            collect(first)
            // 图集子页: .page-link 里的 /2/ /3/ ...
            let maxSub = 1
            for (const a of first.querySelectorAll(".page-link a.post-page-numbers")) {
                const m = (a.attributes["href"] || "").match(/\/(\d+)\/$/)
                if (m) maxSub = Math.max(maxSub, parseInt(m[1]))
            }
            for (let p = 2; p <= maxSub; p++) {
                collect(await getHtml(`${base}${p}/`))
            }
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["misskon.com"],
            linkToId: (url) => /^https:\/\/misskon\.com\/\d+-[a-z0-9\-]+\/$/.test(url) ? url : null,
        },
    }
}
