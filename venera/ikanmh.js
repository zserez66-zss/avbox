/** 漫小肆韓漫 ikanmh.xyz 的 Venera 漫画源。
 * 列表: /booklist/?tag=&area=&end=&page= (卡片 ul.manga-list-2 li)
 *   end: -1 全部 / 0 连载中 / 1 已完结; area: -1 全部 / 1 韩国 / 2 日本 / 3 台湾
 *   题材标签来自站点 /tag 页的真实分类; 分页只有上一页/下一页按钮
 * 搜索: /search?keyword= (结果卡片是 ul.book-list li, 与列表页不同)
 * 详情: .detail-main-*, 章节 #detail-list-select 正序全量渲染
 * 阅读: #cp_img img.lazy 的 data-original (图片在 www.jjmhw11.top)
 */

const BASE = "https://ikanmh.xyz"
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

class Ikanmh extends ComicSource {
    name = "漫小肆韓漫"
    key = "ikanmh"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // ---------- 列表 ----------
    parseList(doc) {
        // 列表页卡片: ul.manga-list-2 li
        let comics = doc.querySelectorAll(".manga-list-2 li").map(e => {
            const a = e.querySelector(".manga-list-2-cover a") || e.querySelector("a")
            const img = e.querySelector("img")
            const titleEl = e.querySelector(".manga-list-2-title a") || e.querySelector(".manga-list-2-title")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (titleEl?.text || a?.attributes["title"] || "").trim(),
                cover: abs(img?.attributes["data-original"] || img?.attributes["src"]),
                subTitle: e.querySelector(".manga-list-2-tip")?.text?.trim(),
            })
        }).filter(c => c.id && c.title)
        if (comics.length) return comics
        // 搜索结果卡片: ul.book-list li
        return doc.querySelectorAll(".book-list li").map(e => {
            const a = e.querySelector(".book-list-cover a") || e.querySelector("a")
            const img = e.querySelector("img")
            return new Comic({
                id: abs(a?.attributes["href"] || ""),
                title: (e.querySelector(".book-list-info-title")?.text || a?.attributes["title"] || "").trim(),
                cover: abs(img?.attributes["data-original"] || img?.attributes["src"]),
                subTitle: e.querySelector(".book-list-info-desc")?.text?.trim(),
            })
        }).filter(c => c.id && c.title)
    }

    parseMaxPage(doc, page) {
        // 站点分页只有「下一页」按钮: 有指向下一页的链接就还能翻
        for (const a of doc.querySelectorAll(".pagination a")) {
            const href = a.attributes["href"] || ""
            const m = href.match(/[?&]page=(\d+)/)
            if (m && parseInt(m[1]) === page + 1) return page + 1
        }
        return page
    }

    booklistUrl(param, page) {
        let url = `${BASE}/booklist/?page=${page}`
        if (param) {
            const i = param.indexOf("=")
            url += `&${param.slice(0, i)}=${encodeURIComponent(param.slice(i + 1))}`
        }
        return url
    }

    explore = [{
        title: "漫小肆韓漫",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = await getHtml(this.booklistUrl("", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }]

    category = {
        title: "漫小肆韓漫",
        parts: [
            {
                name: "状态",
                type: "fixed",
                categories: ["全部", "连载中", "已完结"],
                categoryParams: ["end=-1", "end=0", "end=1"],
                itemType: "category",
            },
            {
                name: "地区",
                type: "fixed",
                categories: ["全部地区", "韩国", "日本", "台湾"],
                categoryParams: ["area=-1", "area=1", "area=2", "area=3"],
                itemType: "category",
            },
            {
                name: "题材",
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
            const doc = await getHtml(this.booklistUrl(param || "", page))
            return { comics: this.parseList(doc), maxPage: this.parseMaxPage(doc, page) }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const doc = await getHtml(`${BASE}/search?keyword=${encodeURIComponent(keyword)}`)
            return { comics: this.parseList(doc), maxPage: null }
        },
        optionList: [],
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await getHtml(url)
            const tags = {}
            // .detail-main-info-author 三行同 class: 别名 / 作者 / 地区, 按行首标签区分
            for (const p of doc.querySelectorAll(".detail-main-info-author")) {
                const label = (p.text || "").split(/[:：]/)[0].trim()
                const val = p.querySelector("a")?.text?.trim()
                if (!val) continue
                if (label.includes("作者")) tags["作者"] = [val]
                else if (label.includes("地区")) tags["地区"] = [val]
                else if (label.includes("别名")) tags["别名"] = [val]
            }
            const genre = doc.querySelectorAll(".detail-main-info-class a").map(a => a.text.trim()).filter(Boolean)
            if (genre.length) tags["题材"] = genre
            // 章节: ul#detail-list-select, 页面默认正序 (第1话在前), 全量渲染
            const chapters = new Map()
            for (const a of doc.querySelectorAll("#detail-list-select a")) {
                const href = a.attributes["href"]
                if (href && href.includes("/chapter/")) chapters.set(abs(href), a.text.trim())
            }
            const coverImg = doc.querySelector(".detail-main-cover img")
            return new ComicDetails({
                title: doc.querySelector(".detail-main-info-title")?.text?.trim() || doc.querySelector(".normal-top-title")?.text?.trim(),
                cover: abs(coverImg?.attributes["data-original"] || coverImg?.attributes["src"]),
                description: doc.querySelector(".detail-desc")?.text?.trim(),
                tags,
                chapters,
                url,
            })
        },
        loadEp: async (comicId, epId) => {
            const doc = await getHtml(epId || comicId)
            let images = doc.querySelectorAll("#cp_img img")
                .map(i => abs(i.attributes["data-original"] || i.attributes["src"]))
                .filter(u => u && /\/upload\/book\//.test(u))
            if (!images.length) {
                images = doc.querySelectorAll("img")
                    .map(i => abs(i.attributes["data-original"] || ""))
                    .filter(u => /\/upload\/book\//.test(u))
            }
            return { images }
        },
        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": epId || comicId } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),
        link: {
            domains: ["ikanmh.xyz"],
            linkToId: (url) => /ikanmh\.xyz\/book\/\d+/.test(url) ? url : null,
        },
    }
}
