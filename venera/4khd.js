/** 4KHD（www.4khd.com）Venera 漫画源
 * WordPress 图集站：每个帖子 = 一本单章图集。
 * 图片主通道走 WP REST（按 slug 取 content.rendered，一次拿全图集），
 * 失败时兜底抓详情页 .entry-content 并跟随 .page-links 子页聚合。
 */

const BASE = "https://www.4khd.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}

function abs(u) {
    if (!u) return ""
    u = String(u).trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

// 站点图片全部经 i0.wp.com（WordPress Photon 代理），该域名在部分网络不可达（真机实测无图），
// 一律改走 pic.4khd.com 直连：已实测同一路径返回同一张图（200）.
function deproxy(u) {
    return String(u || "").replace(/^https:\/\/i0\.wp\.com\/pic\.4khd\.com\//, "https://pic.4khd.com/")
}

async function getHtml(url) {
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

// 与已真机验证的 DS 源一致的图集提取：content.rendered 里的 i0.wp.com 代理原图
function extractGalleryImages(html) {
    const out = []
    const re = /<img[^>]+src="(https:\/\/i0\.wp\.com\/pic\.4khd\.com\/[^"]+)"/g
    let m
    while ((m = re.exec(html || "")) !== null) {
        const u = deproxy(m[1].replace(/&amp;/g, "&"))
        if (!out.includes(u)) out.push(u)
    }
    return out
}

class Hd4k extends ComicSource {
    name = "4KHD"
    key = "hd4k"
    version = "1.0.1"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    listUrl(path, page) {
        const u = BASE + path
        return page > 1 ? `${u}?query-3-page=${page}` : u
    }

    parseList(doc) {
        return doc.querySelectorAll("li.wp-block-post").map(e => {
            const a = e.querySelector(".wp-block-post-title a")
            const img = e.querySelector(".wp-block-post-featured-image img")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (a?.text || "").trim(),
                cover: deproxy(abs(img?.attributes["data-src"] || img?.attributes["src"])),
                subTitle: e.querySelector(".wp-block-post-date time")?.text?.trim() || "",
            })
        }).filter(c => c.id && c.title)
    }

    parseMaxPage(doc, page) {
        let max = page
        for (const a of doc.querySelectorAll("a")) {
            const m = (a.attributes["href"] || "").match(/query-3-page=(\d+)/)
            if (m) max = Math.max(max, parseInt(m[1]))
        }
        return max
    }

    async loadList(path, page) {
        const doc = await getHtml(this.listUrl(path, page))
        return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
    }

    explore = [{
        title: "最新",
        type: "multiPageComicList",
        load: async (page) => this.loadList("/", page),
    }]

    category = {
        title: "4KHD",
        parts: [{
            name: "栏目",
            type: "fixed",
            categories: ["最新", "Popular", "Cosplay", "Album"],
            categoryParams: ["/", "/pages/popular", "/pages/cosplay", "/pages/album"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => this.loadList(param || "/", page),
    }

    // 搜索页不渲染任何分页链接，但 /search/<q>/page/N/ 路径真实可用（已实测与第1页不重叠）
    search = {
        load: async (keyword, options, page) => {
            const q = encodeURIComponent(keyword)
            const url = page > 1 ? `${BASE}/search/${q}/page/${page}/` : `${BASE}/search/${q}/`
            const doc = await getHtml(url)
            const comics = this.parseList(doc)
            // 满 12 条认为还有下一页；不足则当前页即末页
            return { comics, maxPage: comics.length >= 12 ? page + 1 : page }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const title = doc.querySelector(".wp-block-post-title")?.text?.trim() || "4KHD 图集"
            const img = doc.querySelector(".entry-content img")
            const cover = deproxy(abs(img?.attributes["data-src"] || img?.attributes["src"]))
            // 详情页没有自锚点的章节，合成唯一「图集」章节指向帖子本身
            const chapters = new Map([[url, "图集"]])
            return new ComicDetails({
                title,
                cover,
                description: title,
                tags: {},
                chapters,
                url,
            })
        },

        loadEp: async (comicId, epId) => {
            const url = epId || comicId
            let images = []
            // 主通道：WP REST 按 slug 取整帖 content.rendered
            const m = String(url).match(/\/content\/\d+\/([^/]+)\.html/)
            if (m) {
                try {
                    const res = await Network.get(`${BASE}/wp-json/wp/v2/posts?slug=${m[1]}`, HEADERS)
                    if (res.status === 200) {
                        const arr = JSON.parse(res.body)
                        images = extractGalleryImages(arr?.[0]?.content?.rendered || "")
                    }
                } catch (e) {
                    images = []
                }
            }
            // 兜底：详情页 .entry-content + .page-links 子页聚合（去重保序）
            if (!images.length) {
                const seen = new Set()
                const queue = [url]
                const visited = new Set()
                while (queue.length && visited.size < 30) {
                    const cur = queue.shift()
                    if (!cur || visited.has(cur)) continue
                    visited.add(cur)
                    const doc = await getHtml(cur)
                    for (const img of doc.querySelectorAll(".entry-content img")) {
                        const u = deproxy(abs(img.attributes["data-src"] || img.attributes["src"]))
                        if (u && u.includes("pic.4khd.com") && !seen.has(u)) {
                            seen.add(u)
                            images.push(u)
                        }
                    }
                    for (const a of doc.querySelectorAll(".page-links a.page-numbers")) {
                        const href = abs(a.attributes["href"])
                        if (href && !visited.has(href) && !queue.includes(href)) queue.push(href)
                    }
                }
            }
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({
            headers: { ...HEADERS, "Referer": epId || comicId || BASE + "/" },
        }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["www.4khd.com"],
            linkToId: (url) => url.includes("/content/") ? url : null,
        },
    }
}
