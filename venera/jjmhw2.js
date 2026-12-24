/** 漫小肆韓漫 (www.jjmhw2.top) 的 Venera 漫画源。
 * 列表: /booklist/ 卡片 ul.manga-list-2 li, 筛选参数 tag/area/end + page 分页
 *       (筛选条来自站点真实 UI: end -1全部/0连载中/1已完结, area 1韩国/2日本/3台湾,
 *        标签来自 /tag 页的 22 个真实标签)
 * 搜索: /search?keyword=<kw>, 结果是 ul.book-list 卡片 (与列表页结构不同, 单独解析)
 * 详情: 章节全在服务端 HTML 里 (#detail-list-select, 正序),
 *       「展开全部章节」只是去掉 CSS 高度限制, 没有 ajax 接口
 * 阅读: 章节页 #cp_img img.lazy 的 data-original 直出 (图在同系域名 jjmhw11.top)
 */

const BASE = "https://www.jjmhw2.top"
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

class Jjmhw2 extends ComicSource {
    name = "漫小肆韓漫"
    key = "jjmhw2"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    parseList(doc) {
        return doc.querySelectorAll(".manga-list-2 li").map(e => {
            const a = e.querySelector(".manga-list-2-cover a") || e.querySelector("a")
            const img = e.querySelector("img")
            const titleEl = e.querySelector(".manga-list-2-title a")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (titleEl?.text || "").trim(),
                cover: abs(img?.attributes["data-original"] || img?.attributes["src"]),
                subTitle: (e.querySelector(".manga-list-2-tip")?.text || "").trim(),
            })
        }).filter(c => c.id && c.title && !/广告|推广/.test(c.title))
    }

    parseSearchList(doc) {
        return doc.querySelectorAll(".book-list li").map(e => {
            const a = e.querySelector(".book-list-cover a") || e.querySelector("a")
            const img = e.querySelector("img")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (e.querySelector(".book-list-info-title")?.text || a?.attributes["title"] || "").trim(),
                cover: abs(img?.attributes["data-original"] || img?.attributes["src"]),
                subTitle: (e.querySelector(".book-list-info-bottom-item")?.text || "").trim(),
            })
        }).filter(c => c.id && c.title)
    }

    parseMaxPage(doc, page) {
        // 分页器只有「下一页」链接: 有更大的 page=N 就说明还有下一页
        const nums = doc.querySelectorAll(".pagination a")
            .map(a => {
                const m = (a.attributes["href"] || "").match(/[?&]page=(\d+)/)
                return m ? parseInt(m[1]) : NaN
            })
            .filter(n => !isNaN(n) && n > page)
        return nums.length ? Math.max(...nums) : page
    }

    listUrl(param, page) {
        let qs = ""
        if (param) {
            if (param.startsWith("tag=")) {
                qs = "tag=" + encodeURIComponent(param.slice(4))
            } else {
                qs = param
            }
        }
        return `${BASE}/booklist/?${qs ? qs + "&" : ""}page=${page}`
    }

    explore = [{
        title: "漫小肆韓漫",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.listUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "漫小肆韓漫",
        parts: [
            {
                name: "进度",
                type: "fixed",
                categories: ["全部", "连载中", "已完结"],
                categoryParams: ["", "end=0", "end=1"],
                itemType: "category",
            },
            {
                name: "地区",
                type: "fixed",
                categories: ["韩国", "日本", "台湾"],
                categoryParams: ["area=1", "area=2", "area=3"],
                itemType: "category",
            },
            {
                name: "标签",
                type: "fixed",
                categories: ["青春", "性感", "长腿", "多人", "御姐", "巨乳", "新婚", "媳妇", "暧昧", "清纯", "调教", "少妇", "风骚", "同居", "淫乱", "好友", "女神", "诱惑", "偷情", "出轨", "正妹", "家教"],
                categoryParams: ["tag=青春", "tag=性感", "tag=长腿", "tag=多人", "tag=御姐", "tag=巨乳", "tag=新婚", "tag=媳妇", "tag=暧昧", "tag=清纯", "tag=调教", "tag=少妇", "tag=风骚", "tag=同居", "tag=淫乱", "tag=好友", "tag=女神", "tag=诱惑", "tag=偷情", "tag=出轨", "tag=正妹", "tag=家教"],
                itemType: "category",
            },
        ],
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
            const doc = await getHtml(`${BASE}/search?keyword=${encodeURIComponent(keyword)}`)
            return { comics: this.parseSearchList(doc), maxPage: null }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            for (const p of doc.querySelectorAll(".detail-main-info-author")) {
                const t = (p.text || "").trim()
                const a = p.querySelector("a")
                if (!a) continue
                if (t.startsWith("作者")) tags["作者"] = [a.text.trim()]
                else if (t.startsWith("地区")) tags["地区"] = [a.text.trim()]
                else if (t.startsWith("别名")) tags["别名"] = [a.text.trim()]
            }
            const genre = doc.querySelectorAll(".detail-main-info-class a").map(a => a.text.trim()).filter(Boolean)
            if (genre.length) tags["分类"] = genre
            // 章节: 服务端全量渲染, DOM 即阅读顺序 (第1話在前)
            const chapters = new Map()
            for (const a of doc.querySelectorAll("#detail-list-select a")) {
                const href = a.attributes["href"]
                if (href && href.includes("/chapter/")) {
                    chapters.set(abs(href), (a.attributes["title"] || a.text || "").trim())
                }
            }
            const coverImg = doc.querySelector(".detail-main-cover img") || doc.querySelector(".detail-main-bg")
            return new ComicDetails({
                title: doc.querySelector(".detail-main-info-title")?.text?.trim(),
                cover: abs(coverImg?.attributes["data-original"] || coverImg?.attributes["src"]),
                description: doc.querySelector(".detail-desc")?.text?.trim(),
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const doc = await getHtml(epId || comicId)
            const images = doc.querySelectorAll("#cp_img img")
                .map(i => abs(i.attributes["data-original"] || i.attributes["src"]))
                .filter(u => u && u.includes("/static/upload/book/"))
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["www.jjmhw2.top"],
            linkToId: (url) => /\/book\/\d+/.test(url) ? url : null,
        },
    }
}
