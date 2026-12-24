/** V2PH 微图坊（www.v2ph.com）Venera 漫画源
 * 亚洲写真图集站：每个 /album/<id>.html = 一本单章图集，详情页
 * img.album-photo 出图、?page=N 分页，loadEp 会把所有子页拼齐。
 * 主站套 Cloudflare 挑战（图片 CDN cdn.v2ph.com 可直连）：首次使用先到
 * 源设置点「登录」，在内置浏览器过一次验证；部分图集完整浏览需站内
 * 免费账号，同样在该 WebView 里登录即可，cookie 会同步。
 * 结构依据 2026-08/03 存档页 + 公开用户脚本选择器确认；
 * 沙箱直连被 CF 挡，未能实测（见交付说明）。
 */

const BASE = "https://www.v2ph.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Referer": BASE + "/",
}

function abs(u) {
    if (!u) return ""
    u = String(u).trim()
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

function isChallenge(res) {
    return (res.status === 403 || res.status === 503) &&
        /Just a moment|cf-browser-verification|challenge-platform|_cf_chl_opt/i.test(res.body || "")
}

async function getHtml(url) {
    const res = await Network.get(url, HEADERS)
    if (isChallenge(res)) throw "站点开启了 Cloudflare 验证：到源设置里点「登录」，在内置浏览器过一次验证后再用"
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

class V2ph extends ComicSource {
    name = "V2PH"
    key = "v2ph"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    account = {
        loginWithWebview: {
            url: BASE + "/",
            checkStatus: (url, title) => !!url && url.includes("v2ph.com") && !/moment|Cloudflare|challenge/i.test(title || ""),
        },
        logout: () => Network.deleteCookies(BASE),
    }

    // ---------- 列表 ----------
    parseList(doc) {
        const seen = new Set()
        const comics = []
        for (const e of doc.querySelectorAll(".card")) {
            const a = e.querySelector("a.media-cover") || e.querySelector(".card-body h6 a")
            const img = e.querySelector("img.card-img-top")
            const id = abs(a?.attributes["href"] || "")
            if (!/\/album\/[A-Za-z0-9]+\.html$/.test(id) || seen.has(id)) continue
            const title = (e.querySelector(".card-body h6 a")?.text || img?.attributes["alt"] || "").trim()
            if (!title) continue
            seen.add(id)
            comics.push(new Comic({
                id,
                title,
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: e.querySelector(".album-photos .badge")?.text?.trim() || "",
            }))
        }
        return comics
    }

    parseMaxPage(doc, page) {
        let max = page
        for (const a of doc.querySelectorAll(".pagination a")) {
            const m = (a.attributes["href"] || "").match(/[?&]page=(\d+)/)
            if (m) max = Math.max(max, parseInt(m[1]))
        }
        return max
    }

    async loadList(path, page) {
        const url = page > 1 ? `${BASE}${path}?page=${page}` : `${BASE}${path}`
        const doc = await getHtml(url)
        return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
    }

    // 首页只有 Featured + Latest 两组卡片、无分页，单页返回
    explore = [{
        title: "V2PH",
        type: "multiPageComicList",
        load: async (page) => {
            if (page > 1) return { comics: [], maxPage: 1 }
            const doc = await getHtml(BASE + "/")
            return { comics: this.parseList(doc), maxPage: 1 }
        },
    }]

    category = {
        title: "V2PH",
        parts: [
            {
                name: "分类",
                type: "fixed",
                categories: ["女神", "性感", "COSPLAY", "清纯", "比基尼", "日本", "杂志", "美腿"],
                categoryParams: ["/category/nvshen", "/category/sexy-girls", "/category/cosplay", "/category/pure", "/category/bikini-girls", "/category/japanese-girls", "/category/magazine", "/category/beautiful-legs"],
                itemType: "category",
            },
            {
                name: "地区",
                type: "fixed",
                categories: ["中国", "日本", "韩国", "台湾", "泰国", "欧美"],
                categoryParams: ["/country/china", "/country/japan", "/country/south-korea", "/country/taiwan", "/country/thailand", "/country/europe"],
                itemType: "category",
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => this.loadList(param || "/category/nvshen", page),
    }

    search = {
        load: async (keyword, options, page) => {
            const q = encodeURIComponent(keyword)
            const url = page > 1 ? `${BASE}/search/?q=${q}&page=${page}` : `${BASE}/search/?q=${q}`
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
            const cats = doc.querySelectorAll('a[href^="/category/"]').map(a => a.text.trim()).filter(Boolean)
            if (cats.length) tags["分类"] = [...new Set(cats)]
            const actors = doc.querySelectorAll('a[href^="/actor/"]').map(a => a.text.trim()).filter(Boolean)
            if (actors.length) tags["模特"] = [...new Set(actors)]
            const firstImg = doc.querySelector("img.album-photo")
            const chapters = new Map([[url, "图集"]])
            return new ComicDetails({
                title: doc.querySelector(".h5.text-center")?.text?.trim() || doc.querySelector("h1")?.text?.trim(),
                cover: abs(firstImg?.attributes["src"] || firstImg?.attributes["data-src"]),
                description: "",
                tags,
                chapters,
                url,
            })
        },

        loadEp: async (comicId, epId) => {
            const base = (epId || comicId).split("?")[0]
            const images = []
            const seen = new Set()
            const collect = (doc) => {
                for (const img of doc.querySelectorAll("img.album-photo")) {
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
            for (const a of first.querySelectorAll(".pagination a")) {
                const m = (a.attributes["href"] || "").match(/[?&]page=(\d+)/)
                if (m) maxSub = Math.max(maxSub, parseInt(m[1]))
            }
            for (let p = 2; p <= Math.min(maxSub, 60); p++) {
                collect(await getHtml(`${base}?page=${p}`))
            }
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({
            headers: { ...HEADERS, "Referer": epId || comicId || BASE + "/" },
        }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["www.v2ph.com"],
            linkToId: (url) => /\/album\/[A-Za-z0-9]+\.html$/.test(url) ? url : null,
        },
    }
}
