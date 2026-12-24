/** 秀色女神（www.xsnvshen.com）Venera 漫画源
 * 写真图集站：每个 /album/<id> = 一本单章图集，详情页每页 10 图、?p=N 分页，
 * loadEp 会把所有子页拼齐。列表卡片 a.itemimg，搜索卡片 #newspiclist。
 * 注意：必须用桌面 UA，移动 UA 会被 302 到 m.xsnvshen.com（结构不同）。
 */

const BASE = "https://www.xsnvshen.com"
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

async function getHtml(url) {
    const res = await Network.get(url, HEADERS)
    if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
    return new HtmlDocument(res.body)
}

class Xsnvshen extends ComicSource {
    name = "秀色女神"
    key = "xsnvshen"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    parseList(doc) {
        // 常规列表（/album/、/album/new/、/album/hd/、/album/tNNN/）
        let comics = doc.querySelectorAll("li.min-h-imgall_300").map(e => {
            const a = e.querySelector("a.itemimg")
            const img = e.querySelector("a.itemimg img")
            const num = e.querySelector(".itemset-num .num")?.text?.trim()
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (a?.attributes["title"] || img?.attributes["alt"] || "").trim(),
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: num ? `${num}张` : "",
            })
        }).filter(c => c.id && c.title && /\/album\/\d+$/.test(c.id))
        if (comics.length) return comics
        // 搜索结果列表（#newspiclist，无分页）
        comics = doc.querySelectorAll("#newspiclist li").map(e => {
            const a = e.querySelector(".titlebox a") || e.querySelector(".picbox a")
            const img = e.querySelector(".picbox img")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (a?.text || "").trim(),
                cover: abs(img?.attributes["src"] || img?.attributes["data-src"]),
                subTitle: "",
            })
        }).filter(c => c.id && c.title && /\/album\/\d+$/.test(c.id))
        return comics
    }

    parseMaxPage(doc, page) {
        let max = page
        for (const a of doc.querySelectorAll("#pageNum a")) {
            const n = parseInt(a.attributes["data-page"] || a.text)
            if (!isNaN(n)) max = Math.max(max, n)
        }
        return max
    }

    async loadList(path, page) {
        const url = page > 1 ? `${BASE}${path}?p=${page}` : `${BASE}${path}`
        const doc = await getHtml(url)
        return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
    }

    explore = [{
        title: "秀色女神",
        type: "multiPageComicList",
        load: async (page) => this.loadList("/album/new/", page),
    }]

    category = {
        title: "秀色女神",
        parts: [
            {
                name: "栏目",
                type: "fixed",
                categories: ["最新", "全部图集", "高清套图", "岛国美女", "韩国", "泰国", "欧美"],
                categoryParams: ["/album/new/", "/album/", "/album/hd/", "/album/t108/", "/album/t180/", "/album/t156/", "/album/t150/"],
                itemType: "category",
            },
            {
                name: "机构",
                type: "fixed",
                categories: ["爱蜜社", "尤蜜荟", "蜜桃社", "美媛馆", "波萝社", "推女郎", "尤果网"],
                categoryParams: ["/album/t1/", "/album/t133/", "/album/t110/", "/album/t102/", "/album/t119/", "/album/t120/", "/album/t162/"],
                itemType: "category",
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => this.loadList(param || "/album/", page),
    }

    // 搜索无分页器，单页返回全部结果
    search = {
        load: async (keyword, options, page) => {
            if (page > 1) return { comics: [], maxPage: page }
            const doc = await getHtml(`${BASE}/search?w=${encodeURIComponent(keyword)}`)
            return { comics: this.parseList(doc), maxPage: 1 }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const title = doc.querySelector("h1")?.text?.trim() || "秀色女神图集"
            const firstImg = doc.querySelector("#arcbox img")
            const meta = doc.querySelector(".swpt-time")?.text?.trim() || ""
            const chapters = new Map([[url, "图集"]])
            return new ComicDetails({
                title,
                cover: abs(firstImg?.attributes["src"] || firstImg?.attributes["data-src"]),
                description: meta.replace(/\s+/g, " "),
                tags: {},
                chapters,
                url,
            })
        },

        loadEp: async (comicId, epId) => {
            const base = (epId || comicId).split("?")[0]
            const images = []
            const seen = new Set()
            const collect = (doc) => {
                for (const img of doc.querySelectorAll("#arcbox img")) {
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
            for (const a of first.querySelectorAll("#pageNum a")) {
                const n = parseInt(a.attributes["data-page"] || "")
                if (!isNaN(n)) maxSub = Math.max(maxSub, n)
            }
            for (let p = 2; p <= Math.min(maxSub, 60); p++) {
                collect(await getHtml(`${base}?p=${p}`))
            }
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({
            headers: { ...HEADERS, "Referer": epId || comicId || BASE + "/" },
        }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["www.xsnvshen.com"],
            linkToId: (url) => /\/album\/\d+$/.test(url) ? url : null,
        },
    }
}
