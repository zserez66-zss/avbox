/** Babes Rater（babesrater.com）Venera 漫画源
 * 写真评分站：每位模特（/person/<id>/<slug>）= 一本单章漫画，
 * 其全部照片（#allPicsContainer，分页 ?page=N）就是章节页；
 * /gallery/<id>/<slug> 图集页同样可打开。
 * 注意：站点按地区有年龄验证法拦截（/account/restricted），
 * 被拦时先到源设置里点「登录」，在内置浏览器登录并完成年龄验证后再用。
 */

const BASE = "https://babesrater.com"
const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
    "Referer": BASE + "/",
    // 地区拦截按出口 IP 判定，复用连接会被钉在被拦的出口上
    "Connection": "close",
}

function abs(u) {
    if (!u) return ""
    u = String(u).trim().replace(/&amp;/g, "&")
    if (u.startsWith("//")) return "https:" + u
    if (/^https?:\/\//.test(u)) return u
    return BASE + (u.startsWith("/") ? "" : "/") + u
}

// 图片原图：去掉 ?w=&h= 缩略参数
function fullImg(u) {
    return abs(u).split("?")[0]
}

class BabesRater extends ComicSource {
    name = "Babes Rater"
    key = "babes_rater"
    version = "1.0.0"
    minAppVersion = "1.0.0"
    url = ""

    // 地区年龄验证拦截页；沙箱/代理出口 IP 轮换时同一页面时拦时放，
    // 重试几次仍被拦就明确提示走登录验证（不绕过验证本身）
    account = {
        loginWithWebview: {
            url: BASE + "/account/login",
            checkStatus: (url, title) => !!url && url.includes("babesrater.com")
                && !/login|restricted/i.test(url) && !/Age Verification|Log In/i.test(title || ""),
        },
        logout: () => Network.deleteCookies(BASE),
    }

    async getText(url) {
        for (let i = 0; i < 10; i++) {
            const res = await Network.get(url, HEADERS)
            if (res.status !== 200) throw `HTTP ${res.status}: ${url}`
            const body = res.body || ""
            if (body.includes("<title>Age Verification Required")) continue
            return body
        }
        throw "站点按地区要求年龄验证：到源设置里点「登录」，登录并完成年龄验证后再用"
    }

    async getDoc(url) {
        return new HtmlDocument(await this.getText(url))
    }

    // 搜索 / 字母列表卡片：li.picListAll 内的模特锚点
    parsePicList(doc) {
        const seen = new Set()
        return doc.querySelectorAll("li.picListAll").map(li => {
            const a = li.querySelector('a[href*="/person/"]')
            const href = a?.attributes["href"] || ""
            if (!href || seen.has(href)) return null
            seen.add(href)
            const img = li.querySelector("img")
            const nameA = li.querySelector(".picListAllName a")
            const title = (nameA?.text || img?.attributes["alt"] || "").trim()
            const cover = img?.attributes["data-src"] || img?.attributes["src"] || ""
            if (!title || !cover) return null
            return new Comic({ id: abs(href), title, cover: abs(cover) })
        }).filter(Boolean)
    }

    // Top100 榜单：.hottestLeft li，h2 模特名 + .hottestPic 封面
    parseHottest(doc) {
        const seen = new Set()
        return doc.querySelectorAll(".hottestLeft li").map(li => {
            const a = li.querySelector("h2 a")
            const href = a?.attributes["href"] || ""
            if (!href || seen.has(href)) return null
            seen.add(href)
            const img = li.querySelector(".hottestPic img")
            const title = (a.text || "").trim()
            const cover = img?.attributes["data-src"] || img?.attributes["src"] || ""
            if (!title || !cover) return null
            const rating = /Rating:?\s*([\d.]+)\/10/.exec(li.text || "")?.[1]
            return new Comic({
                id: abs(href), title, cover: abs(cover),
                subTitle: rating ? `Rating ${rating}/10` : undefined,
            })
        }).filter(Boolean)
    }

    explore = [
        {
            title: "Hottest Pictures", type: "multiPageComicList",
            load: async (page) => ({
                comics: this.parseHottest(await this.getDoc(`${BASE}/hottest/girlpictures`)),
                maxPage: 1,
            }),
        },
        {
            title: "Hottest Babes", type: "multiPageComicList",
            load: async (page) => ({
                comics: this.parseHottest(await this.getDoc(`${BASE}/hottest/girls`)),
                maxPage: 1,
            }),
        },
        {
            title: "Birthdays", type: "multiPageComicList",
            load: async (page) => {
                const doc = await this.getDoc(`${BASE}/birthdays`)
                const seen = new Set()
                const comics = doc.querySelectorAll("li.article-home").map(li => {
                    const a = li.querySelector('a[href*="/person/"]')
                    const href = a?.attributes["href"] || ""
                    if (!href || seen.has(href)) return null
                    seen.add(href)
                    const img = li.querySelector("img")
                    const title = (li.querySelector(".bdaydiv p")?.text || "")
                        .split(" - Rating")[0].trim() || (img?.attributes["alt"] || "").trim()
                    const cover = img?.attributes["data-src"] || img?.attributes["src"] || ""
                    if (!title || !cover) return null
                    return new Comic({ id: abs(href), title, cover: abs(cover) })
                }).filter(Boolean)
                return { comics, maxPage: 1 }
            },
        },
    ]

    // 按首字母浏览模特名单：/list-all-babes/<字母>[/<页码>]
    category = {
        title: "Babes Rater",
        parts: [{
            name: "Babe List",
            type: "fixed",
            categories: "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
            categoryParams: "abcdefghijklmnopqrstuvwxyz".split(""),
            itemType: "category",
        }],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const url = page <= 1
                ? `${BASE}/list-all-babes/${param}`
                : `${BASE}/list-all-babes/${param}/${page}`
            const doc = await this.getDoc(url)
            const nums = doc.querySelectorAll(`a[href*="/list-all-babes/${param}/"]`)
                .map(a => parseInt((a.attributes["href"] || "").split("/").pop()))
                .filter(n => !isNaN(n))
            return {
                comics: this.parsePicList(doc),
                maxPage: nums.length ? Math.max(page, ...nums) : page,
            }
        },
    }

    search = {
        load: async (keyword, options, page) => {
            const doc = await this.getDoc(
                `${BASE}/search/searchbyname?name=${encodeURIComponent(keyword)}`)
            return { comics: this.parsePicList(doc), maxPage: 1 }
        },
        optionList: [],
    }

    // 人物页照片：#allPicsContainer 内 /picture/ 锚点的图（去缩略参数即原图）
    personImages(doc) {
        const seen = new Set()
        const out = []
        for (const img of doc.querySelectorAll("#allPicsContainer img")) {
            const u = fullImg(img.attributes["data-src"] || img.attributes["src"] || "")
            if (u.includes("hotnessrater.com") && !seen.has(u)) {
                seen.add(u)
                out.push(u)
            }
        }
        return out
    }

    galleryImages(doc) {
        const seen = new Set()
        const out = []
        for (const img of doc.querySelectorAll(".galleryPics img")) {
            const u = fullImg(img.attributes["data-src"] || img.attributes["src"] || "")
            if (u.includes("hotnessrater.com") && !seen.has(u)) {
                seen.add(u)
                out.push(u)
            }
        }
        return out
    }

    comic = {
        loadInfo: async (id) => {
            const url = id.startsWith("http") ? id : abs(id)
            const doc = await this.getDoc(url)
            const isGallery = url.includes("/gallery/")
            let title = doc.querySelector("h1")?.text?.trim() || "Babes Rater"
            if (isGallery) title = title.replace(/^([^:]+):\s*\1:\s*/, "$1: ")
            const images = isGallery ? this.galleryImages(doc) : this.personImages(doc)
            const coverImg = doc.querySelector("#allPicsContainer img, .galleryPics img, .person-bio-div img")
            const cover = coverImg?.attributes["data-src"] || coverImg?.attributes["src"] || images[0] || ""
            const tags = {}
            const rating = doc.querySelector('[itemprop="ratingValue"]')?.text?.trim()
            if (rating) tags["Rating"] = [`${rating}/10`]
            // bio 表格：Birthdate / Measurements 等键值对
            for (const tr of doc.querySelectorAll(".person-bio-div table tr")) {
                const tds = tr.querySelectorAll("td")
                if (tds.length >= 2) {
                    const k = tds[0].text.trim()
                    const v = tds[1].text.trim().replace(/\s+/g, " ")
                    if (k && v) tags[k] = [v]
                }
            }
            const numPics = /(\d+)\s+Nude Pictures of/.exec(doc.querySelector(".numpics")?.text || "")?.[1]
            const count = numPics ? parseInt(numPics) : images.length
            const chapters = new Map([[url, count > 0 ? `${count} Pictures` : "Pictures"]])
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
            if (full.includes("/gallery/")) {
                return { images: this.galleryImages(await this.getDoc(full)) }
            }
            // 人物页照片分页：?page=N&pageHot=1，页脚写 Page X of Y
            const first = await this.getText(full)
            const total = parseInt(/Page 1 of (\d+)/.exec(first)?.[1] || "1")
            const seen = new Set()
            const images = []
            const collect = (doc) => {
                for (const u of this.personImages(doc)) {
                    if (!seen.has(u)) { seen.add(u); images.push(u) }
                }
            }
            collect(new HtmlDocument(first))
            for (let p = 2; p <= Math.min(total, 20); p++) {
                collect(await this.getDoc(`${full}?page=${p}&pageHot=1`))
            }
            return { images }
        },

        onImageLoad: (url, comicId, epId) => ({ headers: { ...HEADERS, "Referer": comicId || BASE + "/" } }),
        onThumbnailLoad: (url) => ({ headers: HEADERS }),

        link: {
            domains: ["babesrater.com", "www.babesrater.com"],
            linkToId: (url) => /\/(person|gallery)\/\d+\//.test(url) ? url : null,
        },
    }
}
