/** Venera 漫画源 · FreeCosplay (freecosplay.net)
 * WordPress 站，走 WP REST API。源内只展示每篇约 7-10 张预览图，
 * 完整图包在原文网盘下载链接里（详情描述附原文地址）。
 * 图片一律改写回源站直链，不用 i0.wp.com。
 */

const BASE = "https://freecosplay.net"
const API = BASE + "/wp-json/wp/v2"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
}
const LIST_FIELDS = "id,date,link,title,jetpack_featured_media_url"

function decodeEntities(s) {
    if (!s) return ""
    return s
        .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
        .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#0?39;/g, "'")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .trim()
}

// i0.wp.com Jetpack CDN 地址改写回源站直链，去掉 resize/fit/ssl 参数
function fixImg(u) {
    if (!u) return ""
    u = decodeEntities(u)
    u = u.replace(/^https?:\/\/i\d\.wp\.com\/freecosplay\.net\//, BASE + "/")
    const q = u.indexOf("?")
    if (q >= 0) u = u.slice(0, q)
    return u
}

async function apiGet(url) {
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    let maxPage = null
    const hdrs = res.headers || {}
    for (const k of Object.keys(hdrs)) {
        if (k.toLowerCase() === "x-wp-totalpages") maxPage = parseInt(hdrs[k]) || null
    }
    return { data: JSON.parse(res.body), maxPage }
}

function toComic(p) {
    return new Comic({
        id: String(p.id),
        title: decodeEntities(p.title && p.title.rendered),
        cover: fixImg(p.jetpack_featured_media_url),
        subTitle: (p.date || "").slice(0, 10),
    })
}

async function loadList(query, page) {
    const url = `${API}/posts?per_page=30&page=${page}&_fields=${LIST_FIELDS}${query}`
    const { data, maxPage } = await apiGet(url)
    return { comics: data.map(toComic).filter(c => c.title && c.cover), maxPage }
}

class FreeCosplay extends ComicSource {
    name = "FreeCosplay"
    key = "freecosplay"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    explore = [{
        title: "FreeCosplay",
        type: "multiPageComicList",
        load: async (page) => loadList("", page),
    }]

    category = {
        title: "FreeCosplay",
        parts: [{
            name: "厂牌",
            type: "fixed",
            categories: ["LEEHEE EXPRESS", "ArtGravia", "DJAWA", "Bimilstory"],
            categoryParams: ["1607", "1602", "1601", "1850"],
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => loadList(`&tags=${param}`, page),
    }

    search = {
        load: async (keyword, options, page) =>
            loadList(`&search=${encodeURIComponent(keyword)}`, page),
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = `${API}/posts/${id}?_embed=wp:term&_fields=id,link,title,jetpack_featured_media_url,_links,_embedded`
            const { data: p } = await apiGet(url)
            const tags = {}
            const termGroups = (p._embedded && p._embedded["wp:term"]) || []
            for (const group of termGroups) {
                for (const t of group || []) {
                    const label = t.taxonomy === "category" ? "Coser" : "厂牌"
                    if (!tags[label]) tags[label] = []
                    if (!tags[label].includes(t.name)) tags[label].push(t.name)
                }
            }
            const chapters = new Map()
            chapters.set("preview", "预览图")
            return new ComicDetails({
                title: decodeEntities(p.title && p.title.rendered),
                cover: fixImg(p.jetpack_featured_media_url),
                description: `源内为预览图（约 7-10 张），完整图包在原文下载链接：${p.link}`,
                tags,
                chapters,
                url: p.link,
            })
        },
        loadEp: async (comicId, epId) => {
            const url = `${API}/posts/${comicId}?_fields=content`
            const { data: p } = await apiGet(url)
            const html = (p.content && p.content.rendered) || ""
            const images = []
            const re = /<img[^>]+src="([^"]+)"/g
            let m
            while ((m = re.exec(html)) !== null) {
                const u = fixImg(m[1])
                if (u && !images.includes(u)) images.push(u)
            }
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: HEADERS }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
    }
}
