class JM extends ComicSource {
    // Note: The fields which are marked as [Optional] should be removed if not used

    // name of the source
    name = "禁漫天堂"

    // unique id of the source
    key = "jm"

    version = "1.5.2"

    minAppVersion = "1.5.0"

    static jmVersion = "2.0.16"

    static jmPkgName = "com.example.app"

    // update url
    url = "https://cdn.jsdelivr.net/gh/venera-app/venera-configs@main/jm.js"

    dailyCheckInInProgress = false

    static fallbackServers = [
        "www.cdntwice.org",
        "www.cdnsha.org",
        "www.cdnaspa.cc",
        "www.cdnntr.cc",
    ];

    static imageUrl = "https://cdn-msp.jmapinodeudzn.net"
    static apiDomains = JM.fallbackServers

    imageHosts = {}
    readingRoutes = new Map()
    startupFinished = false

    static ua = "Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36"

    get ua() {
        return JM.ua;
    }

    get baseUrl() {
        let choice = this.loadSetting('apiDomain')
        let domain = choice === 'auto' ? this.loadData('preferredApiDomain') : JM.apiDomains[Number(choice) - 1]
        return `https://${domain || JM.apiDomains[0]}`
    }

    get imageUrl() {
        let choice = this.loadSetting('imageStream')
        let host = choice === 'auto' ? this.loadData('preferredImageHost') : this.imageHosts[choice]
        return host || JM.imageUrl
    }

    overwriteApiDomains(domains) {
        if (domains.length != 0) JM.apiDomains = domains
    }

    isNum(str) {
        return /^\d+$/.test(str)
    }

    get baseHeaders() {
        return {
            "Accept": "*/*",
            "Accept-Encoding": "gzip, deflate, br, zstd",
            "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
            "Connection": "keep-alive",
            "Origin": "https://localhost",
            "Referer": "https://localhost/",
            "Sec-Fetch-Dest": "empty",
            "Sec-Fetch-Mode": "cors",
            "Sec-Fetch-Site": "cross-site",
            "X-Requested-With": JM.jmPkgName,
        }
    }

    getApiHeaders(time, checkIn = true) {
        if (checkIn && this.loadSetting("dailyCheckInTask")) {
            this.dailyCheckIn(true)
        }
        const jmAuthKey = "18comicAPPContent"
        let token = Convert.md5(Convert.encodeUtf8(`${time}${jmAuthKey}`))

        return {
            ...this.baseHeaders,
            "Authorization": "Bearer",
            "Sec-Fetch-Storage-Access": "active",
            "token": Convert.hexEncode(token),
            "tokenparam": `${time},${JM.jmVersion}`,
            "User-Agent": this.ua,
        }
    }

    getImgHeaders() {
        return {
            "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            "Accept-Encoding": "gzip, deflate, br, zstd",
            "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
            "Connection": "keep-alive",
            "Referer": "https://localhost/",
            "Sec-Fetch-Dest": "image",
            "Sec-Fetch-Mode": "no-cors",
            "Sec-Fetch-Site": "cross-site",
            "Sec-Fetch-Storage-Access": "active",
            "User-Agent": this.ua,
            "X-Requested-With": JM.jmPkgName,
        }
    }

    getCoverUrl(id) {
        return `${this.imageUrl}/media/albums/${id}_3x4.jpg`
    }

    getAvatarUrl(imageName) {
        return `${this.imageUrl}/media/users/${imageName}`
    }

    async init() {
        // Venera can reload sources in the same JS engine.
        const firstInit = !ComicSource.jmRoutesInitialized
        ComicSource.jmRoutesInitialized = true
        try {
            this.domainRefresh = this.loadSetting('refreshDomainsOnStart') ? this.refreshApiDomains(false) : null
            if (firstInit) await this.selectRoutes(false)
            else await this.domainRefresh
            let stream = this.loadSetting('imageStream')
            if (stream !== 'auto' && !this.imageHosts[stream]) {
                await this.refreshImgUrl(false)
                return
            }
        } finally {
            this.startupFinished = true
        }
        if (this.loadSetting('dailyCheckInTask')) await this.dailyCheckIn(true)
    }

    /**
     *
     * @param showConfirmDialog {boolean}
     */
    async refreshApiDomains(showConfirmDialog) {
        let url = "https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt"
        let domainSecret = "diosfjckwpqpdfjkvnqQjsik"
        let title = ""
        let message = ""
        let servers = []
        let domains = []
        try {
            let res = await this.probe(() => fetch(url, { headers: this.baseHeaders }), Date.now() + 3500)
            if (res && res.status === 200) {
                let data = this.convertData(await res.text(), domainSecret)
                let list = JSON.parse(data).Server
                if (Array.isArray(list)) servers = list.filter(s => typeof s === 'string' && /^[a-z0-9.-]+$/i.test(s)).slice(0, 4)
            }
        } catch (error) {
            servers = []
        }
        if (servers.length) {
            title = "Update Success"
            message = "\n"
        }
        if (servers.length === 0) {
            title = "Update Failed"
            message = `Using built-in domains:\n\n`
            servers = JM.fallbackServers
        }
        for (let i = 0; i < servers.length; i++) {
            message = message + `線路${i + 1}:  ${servers[i]}\n\n`
            domains.push(servers[i])
        }
        if (showConfirmDialog) {
            UI.showDialog(
                title,
                message,
                [
                    {
                        text: "Cancel",
                        callback: () => { }
                    },
                    {
                        text: "Apply",
                        callback: () => {
                            this.overwriteApiDomains(domains)
                            this.refreshImgUrl(true)
                        }
                    }
                ]
            )
        } else {
            this.overwriteApiDomains(domains)
        }
    }

    /**
     *
     * @param showMessage {boolean}
     */
    async refreshImgUrl(showMessage) {
        let index = this.loadSetting('imageStream')
        if (index === 'auto') return
        this.requestedImageStream = index
        let host = await this.probe(() => this.streamHost(this.baseUrl, index, true), Date.now() + 3500)
        if (host && this.loadSetting('imageStream') === index) {
            this.imageHosts[index] = host
            if (showMessage) {
                UI.showMessage(`Image Stream ${index}:\n${host}`)
            }
        }
    }

    async streamHost(api, index, checkIn = false) {
        let data = JSON.parse(await this.get(`${api}/setting?app_img_shunt=${index}&express=`, checkIn))
        if (typeof data.img_host !== 'string' || !/^https?:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i.test(data.img_host)) {
            throw 'Invalid image host'
        }
        return data.img_host.replace(/\/$/, '')
    }

    // Venera exposes a timer but no HTTP cancellation API. Late responses have no side effects.
    async probe(request, deadline) {
        let wait = Math.min(3500, deadline - Date.now())
        if (wait <= 0) return null
        let expires = Date.now() + wait
        try {
            let result = await Promise.race([request(), new Promise(resolve => setTimeout(() => resolve(null), wait))])
            return Date.now() <= expires ? result : null
        } catch (_) {
            return null
        }
    }

    async selectRoutes(showResult) {
        if (!this.routeTest) {
            if (showResult) this.readingRoutes.clear()
            this.routeTest = this.measureRoutes().finally(() => { this.routeTest = null })
        }
        let lines = await this.routeTest
        if (showResult) UI.showMessage(lines.join('\n') || this.translate('Both routes are set manually'))
    }

    async measureRoutes() {
        await this.domainRefresh
        let deadline = Date.now() + 16000
        let apiChoice = this.loadSetting('apiDomain')
        let imageChoice = this.loadSetting('imageStream')
        let lines = []
        if (apiChoice === 'auto') {
            let domains = JM.apiDomains
            let results = await Promise.all([...new Set(domains)].map(domain => this.probe(async () => {
                let start = Date.now()
                let host = await this.streamHost(`https://${domain}`, imageChoice === 'auto' ? '1' : imageChoice)
                return { domain, host, ms: Date.now() - start }
            }, deadline)))
            let best = results.filter(Boolean).sort((a, b) => a.ms - b.ms)[0]
            if (ComicSource.sources[this.key] !== this) return []
            if (this.loadSetting('apiDomain') === 'auto') {
                if (best) {
                    this.saveData('preferredApiDomain', best.domain)
                    if (imageChoice !== 'auto') this.imageHosts[imageChoice] = best.host
                }
                let result = best ? `${domains.indexOf(best.domain) + 1} ${best.ms} ms` : this.translate('Keeping current route')
                lines.push(`API - ${result}`)
            }
        }
        if (imageChoice === 'auto' && this.loadSetting('imageStream') === 'auto') {
            let best = await this.measureImages(this.baseUrl, deadline)
            if (ComicSource.sources[this.key] !== this) return []
            if (this.loadSetting('imageStream') === 'auto') {
                if (best) this.saveData('preferredImageHost', best.host)
                let result = best ? `${best.index} ${Math.round(best.speed)} KiB/s` : this.translate('Keeping current route')
                lines.push(`${this.translate('Image Stream')} - ${result}`)
            }
        }
        return lines
    }

    async measureImages(api, deadline) {
        // Use a cover currently listed by JM, so all hosts serve the same path.
        let [sample, hosts] = await Promise.all([
            this.probe(async () => {
                let groups = JSON.parse(await this.get(`${api}/promote?page=0`, false))
                for (let group of groups) {
                    if (['library', 'novels'].includes(group.type)) continue
                    let comic = group.content?.find(item => /^\d+$/.test(item.id))
                    if (comic) return `/media/albums/${comic.id}_3x4.jpg`
                }
            }, deadline),
            Promise.all(['1', '2', '3', '4'].map(index => this.probe(() => this.streamHost(api, index), deadline)))
        ])
        for (let i = 0; i < hosts.length; i++) {
            if (hosts[i]) this.imageHosts[String(i + 1)] = hosts[i]
        }
        if (!sample) return null
        let matches = new Map()
        let pending = new Set()
        for (let i = 0; i < hosts.length; i++) {
            let host = hosts[i]
            if (!host || hosts.indexOf(host) !== i) continue
            // A timed-out transfer may still be running in the host.
            if (pending.size >= 2) await this.probe(() => Promise.race(pending), deadline)
            if (pending.size >= 2 || Date.now() >= deadline) break
            let start = Date.now()
            let download = Network.fetchBytes('GET', host + sample, {
                ...this.getImgHeaders(), 'Accept': 'image/jpeg', 'Cache-Control': 'no-cache'
            }, null).catch(() => null).finally(() => pending.delete(download))
            pending.add(download)
            let res = await this.probe(() => download, deadline)
            let elapsed = Math.max(1, Date.now() - start)
            if (!res || res.status !== 200 || !res.body) continue
            let bytes = new Uint8Array(res.body)
            let n = bytes.length
            if (n < 4096 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[n - 2] !== 255 || bytes[n - 1] !== 217) continue
            let hash = Convert.hexEncode(Convert.md5(bytes.buffer))
            let group = matches.get(hash) || []
            group.push({ index: i + 1, host, speed: n * 1000 / (1024 * elapsed) })
            matches.set(hash, group)
        }
        // Inconsistent copies with no clear consensus cannot determine a winner.
        let groups = [...matches.values()].sort((a, b) => b.length - a.length)
        if (!groups.length || groups[0].length === groups[1]?.length) return null
        return groups[0].sort((a, b) => b.speed - a.speed)[0]
    }

    chapterRoute(comicId, imageUrl) {
        let route = this.readingRoutes.get(comicId)
        if (!route && (!this.startupFinished || this.routeTest)) {
            let apiChoice = this.loadSetting('apiDomain')
            let imageChoice = this.loadSetting('imageStream')
            // The reader can resume with cached chapter URLs before calling loadEp.
            let imageHost = imageUrl?.match(/^(https?:\/\/[^/]+)\/media\/photos\//i)?.[1]
            if (apiChoice === 'auto' || imageChoice === 'auto') {
                route = { api: this.baseUrl, image: imageHost || this.imageUrl, apiChoice, imageChoice }
                this.readingRoutes.set(comicId, route)
            }
        }
        return {
            api: route && route.apiChoice === this.loadSetting('apiDomain') ? route.api : this.baseUrl,
            image: route && route.imageChoice === this.loadSetting('imageStream') ? route.image : this.imageUrl
        }
    }

    /**
     *
     * @param comic {object}
     * @returns {Comic}
     */
    parseComic(comic) {
        let id = comic.id.toString()
        let author = comic.author
        let title = comic.name
        let description = comic.description ?? ""
        let cover = this.getCoverUrl(id)
        let tags = []
        if (comic["category"]["title"]) {
            tags.push(comic["category"]["title"])
        }
        if (comic["category_sub"]["title"]) {
            tags.push(comic["category_sub"]["title"])
        }
        return new Comic({
            id: id,
            title: title,
            subTitle: author,
            cover: cover,
            tags: tags,
            description: description
        })
    }

    /**
     *
     * @param input {string}
     * @param secret {string}
     * @returns {string}
     */
    convertData(input, secret) {
        let key = Convert.encodeUtf8(Convert.hexEncode(Convert.md5(Convert.encodeUtf8(secret))))
        let data = Convert.decodeBase64(input)
        let decrypted = Convert.decryptAesEcb(data, key)
        let res = Convert.decodeUtf8(decrypted)
        let start = 0
        while (start < res.length && res[start] !== '{' && res[start] !== '[') {
            start++
        }
        let end = res.length - 1
        while (end > start && res[end] !== '}' && res[end] !== ']') {
            end--
        }
        return res.substring(start, end + 1)
    }

    /**
     *
     * @param url {string}
     * @returns {Promise<string>}
     */
    async get(url, checkIn = true) {
        let time = Math.floor(Date.now() / 1000)
        let kJmSecret = "185Hcomic3PAPP7R"
        let res = await Network.get(url, this.getApiHeaders(time, checkIn))
        if (res.status !== 200) {
            if (res.status === 401) {
                let json = JSON.parse(res.body)
                let message = json.errorMsg
                if (message === "請先登入會員" && this.isLogged) {
                    throw 'Login expired'
                }
                throw message ?? 'Invalid Status Code: ' + res.status
            }
            throw 'Invalid Status Code: ' + res.status
        }
        let json = JSON.parse(res.body)
        let data = json.data
        if (typeof data !== 'string') {
            throw 'Invalid Data'
        }
        return this.convertData(data, `${time}${kJmSecret}`)
    }

    async post(url, body) {
        let time = Math.floor(Date.now() / 1000)
        let kJmSecret = "185Hcomic3PAPP7R"
        let res = await Network.post(url, {
            ...this.getApiHeaders(time),
            "Content-Type": "application/x-www-form-urlencoded"
        }, body)
        if (res.status !== 200) {
            if (res.status === 401) {
                let json = JSON.parse(res.body)
                let message = json.errorMsg
                if (message === "請先登入會員" && this.isLogged) {
                    throw 'Login expired'
                }
                throw message ?? 'Invalid Status Code: ' + res.status
            }
            throw 'Invalid Status Code: ' + res.status
        }
        let json = JSON.parse(res.body)
        let data = json.data
        if (typeof data !== 'string') {
            throw 'Invalid Data'
        }
        return this.convertData(data, `${time}${kJmSecret}`)
    }

    async dailyCheckIn(isTask = false) {
        if (this.dailyCheckInInProgress) return
        this.dailyCheckInInProgress = true
        const throwError = (msg) => {
            UI.showMessage(msg)
            throw msg
        }
        try {
            const lastCheckInDate = this.loadData("lastCheckInDate")
            const today = new Date().toLocaleDateString('zh-CN')
            if (lastCheckInDate && lastCheckInDate === today) {
                if (isTask) return
                throwError("Already checked in today")
            }
            if (!this.isLogged) {
                if (isTask) return
                throwError("Please login to check-in")
            }
            const uid = this.loadData("uid")
            if (!uid) {
                throwError("Invalid uid, please login again")
            }
            const checkRecordRes = await this.get(`${this.baseUrl}/daily?user_id=${uid}`)
            const checkRecord = JSON.parse(checkRecordRes)
            if (!('daily_id' in checkRecord)) {
                throwError("Invalid daily_id, check-in failed")
            }
            const daily_id = checkRecord.daily_id
            const checkResultRes = await this.post(`${this.baseUrl}/daily_chk`, `user_id=${uid}&daily_id=${daily_id}`)
            const checkResult = JSON.parse(checkResultRes)
            if (!checkResult.msg) {
                throwError("Invalid check-in result, check-in failed")
            }
            UI.showMessage(checkResult.msg)
            this.saveData("lastCheckInDate", today)
        } finally {
            this.dailyCheckInInProgress = false
        }
    }

    // [Optional] account related
    account = {
        /**
         * [Optional] login with account and password, return any value to indicate success
         * @param account {string}
         * @param pwd {string}
         * @returns {Promise<any>}
         */
        login: async (account, pwd) => {
            let time = Math.floor(Date.now() / 1000)
            let res = await this.post(
                `${this.baseUrl}/login`,
                `username=${encodeURIComponent(account)}&password=${encodeURIComponent(pwd)}`
            )
            let json = JSON.parse(res)
            if (json.uid) {
                this.saveData("uid", json.uid)
            }
            return "ok"
        },

        /**
         * logout function, clear account related data
         */
        logout: () => {
            for (let url of JM.apiDomains) {
                Network.deleteCookies(url)
            }
        },

        // {string?} - register url
        registerWebsite: null
    }

    // explore page list
    explore = [
        {
            // title of the page.
            // title is used to identify the page, it should be unique
            title: "禁漫天堂",

            /// multiPartPage or multiPageComicList or mixed
            type: "multiPartPage",

            /**
             * load function
             * @param page {number | null} - page number, null for `singlePageWithMultiPart` type
             * @returns {{}}
             * - for `multiPartPage` type, return [{title: string, comics: Comic[], viewMore: string?}]
             * - for `multiPageComicList` type, for each page(1-based), return {comics: Comic[], maxPage: number}
             * - for `mixed` type, use param `page` as index. for each index(0-based), return {data: [], maxPage: number?}, data is an array contains Comic[] or {title: string, comics: Comic[], viewMore: string?}
             */
            load: async (page) => {
                let res = await this.get(`${this.baseUrl}/promote?page=0`)
                let result = []

                for (let e of JSON.parse(res)) {
                    let title = e["title"]
                    let type = e.type
                    let id = e.id.toString()
                    if (type === 'category_id') {
                        id = e.slug
                    }
                    if (['library', 'novels'].includes(type)) {
                        continue
                    }
                    let comics = e.content.map((e) => this.parseComic(e))
                    result.push({
                        title: e.title,
                        comics: comics,
                        viewMore: `category:${title}@${id}`
                    })
                }

                return result
            },
        }
    ]

    // categories
    category = {
        /// title of the category page, used to identify the page, it should be unique
        title: "禁漫天堂",
        parts: [
            {
                name: "每週必看",
                type: "fixed",
                categories: ["每週必看"],
                itemType: "category",
            },
            {
                name: "成人A漫",
                type: "fixed",
                categories: ["最新A漫", "同人", "單本", "短篇", "其他類", "韓漫", "美漫", "Cosplay", "3D", "禁漫漢化組"],
                itemType: "category",
                categoryParams: [
                    "0",
                    "doujin",
                    "single",
                    "short",
                    "another",
                    "hanman",
                    "meiman",
                    "another_cosplay",
                    "3D",
                    "禁漫漢化組"
                ],
            },
            {
                name: "主題A漫",
                type: "fixed",
                categories: [
                    '無修正',
                    '劇情向',
                    '青年漫',
                    '校服',
                    '純愛',
                    '人妻',
                    '教師',
                    '百合',
                    'Yaoi',
                    '性轉',
                    'NTR',
                    '女裝',
                    '癡女',
                    '全彩',
                    '女性向',
                    '完結',
                    '純愛',
                    '禁漫漢化組'
                ],
                itemType: "search",
            },
            {
                name: "角色扮演",
                type: "fixed",
                categories: [
                    '御姐',
                    '熟女',
                    '巨乳',
                    '貧乳',
                    '女性支配',
                    '教師',
                    '女僕',
                    '護士',
                    '泳裝',
                    '眼鏡',
                    '連褲襪',
                    '其他制服',
                    '兔女郎'
                ],
                itemType: "search",
            },
            {
                name: "特殊PLAY",
                type: "fixed",
                categories: [
                    '群交',
                    '足交',
                    '束縛',
                    '肛交',
                    '阿黑顏',
                    '藥物',
                    '扶他',
                    '調教',
                    '野外露出',
                    '催眠',
                    '自慰',
                    '觸手',
                    '獸交',
                    '亞人',
                    '怪物女孩',
                    '皮物',
                    'ryona',
                    '騎大車'
                ],
                itemType: "search",
            },
            {
                name: "特殊PLAY",
                type: "fixed",
                categories: ['CG', '重口', '獵奇', '非H', '血腥暴力', '站長推薦'],
                itemType: "search",
            },
        ],
        // enable ranking page
        enableRankingPage: true,
    }

    /// category comic loading related
    categoryComics = {
        /**
         * load comics of a category
         * @param category {string} - category name
         * @param param {string?} - category param
         * @param options {string[]} - options from optionList
         * @param page {number} - page number
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        load: async (category, param, options, page) => {
            if (category !== "每週必看") {
                param ??= category
                param = encodeURIComponent(param)
                let res = await this.get(`${this.baseUrl}/categories/filter?o=${options[0]}&c=${param}&page=${page}`)
                let data = JSON.parse(res)
                let total = data.total
                let maxPage = Math.ceil(total / 80)
                let comics = data.content.map((e) => this.parseComic(e))
                return {
                    comics: comics,
                    maxPage: maxPage
                }
            } else {
                let res = await this.get(`${this.baseUrl}/week/filter?id=${options[0]}&type=${options[1]}&page=0`)
                let data = JSON.parse(res)
                let comics = data.list.map((e) => this.parseComic(e))
                return {
                    comics: comics,
                    maxPage: 1
                }
            }
        },
        /**
         * [Optional] load options dynamically. If `optionList` is provided, this will be ignored.
         * @param category {string}
         * @param param {string?}
         * @return {Promise<{options: string[], label?: string}[]>} - return a list of option group, each group contains a list of options
         */
        optionLoader: async (category, param) => {
            if (category !== "每週必看") {
                return [
                    {
                        label: "排序",
                        // For a single option, use `-` to separate the value and text, left for value, right for text
                        options: [
                            "mr-最新",
                            "mv-總排行",
                            "mv_m-月排行",
                            "mv_w-周排行",
                            "mv_t-日排行",
                            "mp-最多圖片",
                            "tf-最多喜歡",
                        ],
                    }
                ]
            } else {
                let res = await this.get(`${this.baseUrl}/week`)
                let data = JSON.parse(res)
                let options = []
                for (let e of data["categories"]) {
                    options.push(`${e["id"]}-${e["time"]}`)
                }
                return [
                    {
                        label: "時間",
                        options: options,
                    },
                    {
                        label: "類型",
                        options: [
                            "manga-日漫",
                            "hanman-韓漫",
                            "another-其他",
                        ]
                    }
                ]
            }
        },
        ranking: {
            // For a single option, use `-` to separate the value and text, left for value, right for text
            options: [
                "mv-總排行",
                "mv_m-月排行",
                "mv_w-周排行",
                "mv_t-日排行",
            ],
            /**
             * load ranking comics
             * @param option {string} - option from optionList
             * @param page {number} - page number
             * @returns {Promise<{comics: Comic[], maxPage: number}>}
             */
            load: async (option, page) => {
                return this.categoryComics.load("總排行", "0", [option], page)
            }
        }
    }

    /// search related
    search = {
        /**
         * load search result
         * @param keyword {string}
         * @param options {(string | null)[]} - options from optionList
         * @param page {number}
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        load: async (keyword, options, page) => {
            keyword = keyword.trim()
            keyword = encodeURIComponent(keyword)
            keyword = keyword.replace(/%20/g, '+')
            let url = `${this.baseUrl}/search?search_query=${keyword}&o=${options[0]}`
            if (page > 1) {
                url += `&page=${page}`
            }
            let res = await this.get(url)
            let data = JSON.parse(res)
            let total = data.total
            let maxPage = Math.ceil(total / 80)
            let comics = data.content.map((e) => this.parseComic(e))
            return {
                comics: comics,
                maxPage: maxPage
            }
        },

        // provide options for search
        optionList: [
            {
                type: "select",
                // For a single option, use `-` to separate the value and text, left for value, right for text
                options: [
                    "mr-最新",
                    "mv-總排行",
                    "mv_m-月排行",
                    "mv_w-周排行",
                    "mv_t-日排行",
                    "mp-最多圖片",
                    "tf-最多喜歡",
                ],
                // option label
                label: "排序",
            }
        ],
    }

    // favorite related
    favorites = {
        multiFolder: true,
        /**
         * add or delete favorite.
         * throw `Login expired` to indicate login expired, App will automatically re-login and re-add/delete favorite
         * @param comicId {string}
         * @param folderId {string}
         * @param isAdding {boolean} - true for add, false for delete
         * @param favoriteId {string?} - [Comic.favoriteId]
         * @returns {Promise<any>} - return any value to indicate success
         */
        addOrDelFavorite: async (comicId, folderId, isAdding, favoriteId) => {
            if (isAdding) {
                await this.post(`${this.baseUrl}/favorite`, `aid=${comicId}`)
                await this.post(`${this.baseUrl}/favorite_folder`, `type=move&folder_id=${folderId}&aid=${comicId}`)
            } else {
                await this.post(`${this.baseUrl}/favorite`, `aid=${comicId}`)
            }
        },
        /**
         * load favorite folders.
         * throw `Login expired` to indicate login expired, App will automatically re-login retry.
         * if comicId is not null, return favorite folders which contains the comic.
         * @param comicId {string?}
         * @returns {Promise<{folders: {[p: string]: string}, favorited: string[]}>} - `folders` is a map of folder id to folder name, `favorited` is a list of folder id which contains the comic
         */
        loadFolders: async (comicId) => {
            let res = await this.get(`${this.baseUrl}/favorite`)
            let folders = {
                "0": this.translate("All")
            }
            let json = JSON.parse(res)
            for (let e of json.folder_list) {
                folders[e.FID.toString()] = e.name
            }
            return {
                folders: folders,
                favorited: []
            }
        },
        /**
         * add a folder
         * @param name {string}
         * @returns {Promise<any>} - return any value to indicate success
         */
        addFolder: async (name) => {
            await this.post(`${this.baseUrl}/favorite_folder`, `type=add&folder_name=${name}`)
        },
        /**
         * delete a folder
         * @param folderId {string}
         * @returns {Promise<void>} - return any value to indicate success
         */
        deleteFolder: async (folderId) => {
            await this.post(`${this.baseUrl}/favorite_folder`, `type=del&folder_id=${folderId}`)
        },
        /**
         * load comics in a folder
         * throw `Login expired` to indicate login expired, App will automatically re-login retry.
         * @param page {number}
         * @param folder {string?} - folder id, null for non-multi-folder
         * @returns {Promise<{comics: Comic[], maxPage: number}>}
         */
        loadComics: async (page, folder) => {
            let order = this.loadSetting('favoriteOrder')
            let res = await this.get(`${this.baseUrl}/favorite?folder_id=${folder}&page=${page}&o=${order}`)
            let json = JSON.parse(res)
            let total = json.total
            let maxPage = Math.ceil(total / 20)
            let comics = json.list.map((e) => this.parseComic(e))
            return {
                comics: comics,
                maxPage: maxPage
            }
        },
        singleFolderForSingleComic: true,
    }

    /// single comic related
    comic = {
        /**
         * load comic info
         * @param id {string}
         * @returns {Promise<ComicDetails>}
         */
        loadInfo: async (id) => {
            if (id.startsWith('jm')) {
                id = id.substring(2)
            }
            let res = await this.get(`${this.baseUrl}/album?id=${id}`);
            let data = JSON.parse(res)
            let author = data.author ?? []
            let works = data.works ?? []
            let actors = data.actors ?? []
            let chapters = new Map()
            let series = (data.series ?? []).sort((a, b) => a.sort - b.sort)
            for (let e of series) {
                let title = e.name ?? ''
                title = title.trim()
                if (title.length === 0) {
                    title = `第${e["sort"]}話`
                }
                let id = e.id.toString()
                chapters.set(id, title)
            }
            if (chapters.size === 0) {
                chapters.set(id, '第1話')
            }
            let tags = data.tags ?? []
            let related = data["related_list"].map((e) => new Comic({
                id: e.id.toString(),
                title: e.name,
                subtitle: e.author ?? "",
                cover: this.getCoverUrl(e.id),
                description: e.description ?? ""
            }))
            let updateTimeStamp = data["addtime"];
            let date = new Date(updateTimeStamp * 1000)
            let updateDate = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

            return new ComicDetails({
                title: data.name,
                cover: this.getCoverUrl(id),
                description: data.description,
                likesCount: Number(data.likes),
                chapters: chapters,
                tags: {
                    "Author": author,
                    "Tag": tags,
                    "Work": works,
                    "Actor": actors,
                    "View": data.total_views ? [data.total_views] : [],
                },
                recommend: related,
                isFavorite: data.is_favorite ?? false,
                isLiked: data.liked ?? false,
                updateTime: updateDate,
            })
        },
        /**
         * load images of a chapter
         * @param comicId {string}
         * @param epId {string?}
         * @returns {Promise<{images: string[]}>}
         */
        loadEp: async (comicId, epId) => {
            // A select setting has no change callback. Resolve a newly fixed stream once.
            let stream = this.loadSetting('imageStream')
            if (this.startupFinished && stream !== 'auto' && !this.imageHosts[stream] && stream !== this.requestedImageStream) {
                await this.refreshImgUrl(false)
            }
            let route = this.chapterRoute(comicId)
            let res = await this.get(`${route.api}/chapter?id=${epId}`);
            let data = JSON.parse(res)
            if (!Array.isArray(data?.images) || data.images.length === 0) {
                throw this.translate('No images returned for this chapter. Please retry.')
            }
            let images = data.images.map((e) => `${route.image}/media/photos/${epId}/${e}`)
            return {
                images: images
            }
        },
        /**
         * [Optional] provide configs for an image loading
         * @param url
         * @param comicId
         * @param epId
         * @returns {{} | Promise<{}>}
         */
        onImageLoad: (url, comicId, epId) => {
            if ((!this.startupFinished || this.routeTest) && !this.readingRoutes.has(comicId)) this.chapterRoute(comicId, url)
            const scrambleId = 220980
            let pictureName = "";
            for (let i = url.length - 1; i >= 0; i--) {
                if (url[i] === '/') {
                    pictureName = url.substring(i + 1, url.length - 5);
                    break;
                }
            }
            epId = Number(epId);
            let num = 0
            if (epId < scrambleId) {
                num = 0
            } else if (epId < 268850) {
                num = 10
            } else if (epId > 421926) {
                let str = epId.toString() + pictureName
                let bytes = Convert.encodeUtf8(str)
                let hash = Convert.md5(bytes)
                let hashStr = Convert.hexEncode(hash)
                let charCode = hashStr.charCodeAt(hashStr.length - 1)
                let remainder = charCode % 8
                num = remainder * 2 + 2
            } else {
                let str = epId.toString() + pictureName
                let bytes = Convert.encodeUtf8(str)
                let hash = Convert.md5(bytes)
                let hashStr = Convert.hexEncode(hash)
                let charCode = hashStr.charCodeAt(hashStr.length - 1)
                let remainder = charCode % 10
                num = remainder * 2 + 2
            }
            if (num <= 1) {
                return {}
            }
            return {
                headers: this.getImgHeaders(),
                // gif 图片不需要修改
                modifyImage: url.endsWith(".gif") ? null : `
                    let modifyImage = (image) => {
                        const num = ${num}
                        let blockSize = Math.floor(image.height / num)
                        let remainder = image.height % num
                        let blocks = []
                        for(let i = 0; i < num; i++) {
                            let start = i * blockSize
                            let end = start + blockSize + (i !== num - 1 ? 0 : remainder)
                            blocks.push({
                                start: start,
                                end: end
                            })
                        }
                        let res = Image.empty(image.width, image.height)
                        let y = 0
                        for(let i = blocks.length - 1; i >= 0; i--) {
                            let block = blocks[i]
                            let currentHeight = block.end - block.start
                            res.fillImageRangeAt(0, y, image, 0, block.start, image.width, currentHeight)
                            y += currentHeight
                        }
                        return res
                    }
                `,
            }
        },
        /**
         * [Optional] provide configs for a thumbnail loading
         * @param url {string}
         * @returns {{}}
         */
        onThumbnailLoad: (url) => {
            return {
                headers: this.getImgHeaders()
            }
        },
        /**
         * [Optional] like or unlike a comic
         * @param id {string}
         * @param isLike {boolean} - true for like, false for unlike
         * @returns {Promise<void>}
         */
        likeComic: async (id, isLike) => {
            let res = await this.post(`${this.baseUrl}/like`, `id=${id}`)
            let json = JSON.parse(res)
            if (json.code !== 200 || json.status === 'error') {
                throw json.msg ?? 'Failed to like/unlike comic'
            }
            return "ok"
        },
        /**
         * [Optional] load comments
         * @param comicId {string}
         * @param subId {string?} - ComicDetails.subId
         * @param page {number}
         * @param replyTo {string?} - commentId to reply, not null when reply to a comment
         * @returns {Promise<{comments: Comment[], maxPage: number?}>}
         */
        loadComments: async (comicId, subId, page, replyTo) => {
            let res = await this.get(`${this.baseUrl}/forum?mode=manhua&aid=${comicId}&page=${page}`)
            let json = JSON.parse(res)
            const pageSize = 6
            return {
                comments: json.list.map((e) => new Comment({
                    avatar: this.getAvatarUrl(e.photo),
                    userName: e.username,
                    time: e.addtime,
                    content: e.content.substring(e.content.indexOf('>') + 1, e.content.lastIndexOf('<')),
                })),
                maxPage: Math.floor(json.total / pageSize) + 1
            }
        },
        /**
         * [Optional] send a comment, return any value to indicate success
         * @param comicId {string}
         * @param subId {string?} - ComicDetails.subId
         * @param content {string}
         * @param replyTo {string?} - commentId to reply, not null when reply to a comment
         * @returns {Promise<any>}
         */
        sendComment: async (comicId, subId, content, replyTo) => {
            let res = await this.post(`${this.baseUrl}/comment`, `aid=${comicId}&comment=${encodeURIComponent(content)}&status=undefined`)
            let json = JSON.parse(res)
            if (json.status === "fail") {
                throw json.msg ?? 'Failed to send comment'
            }
            return "ok"
        },
        // {string?} - regex string, used to identify comic id from user input
        idMatch: "^(\\d+|jm\\d+)$",
        /**
         * [Optional] Handle tag click event
         * @param namespace {string}
         * @param tag {string}
         * @returns {{action: string, keyword: string, param: string?}}
         */
        onClickTag: (namespace, tag) => {
            return {
                action: 'search',
                keyword: tag,
            }
        },
    }


    /*
    [Optional] settings related
    Use this.loadSetting to load setting
    ```
    let setting1Value = this.loadSetting('setting1')
    console.log(setting1Value)
    ```
     */
    settings = {
        refreshDomains: {
            title: "Refresh Domain List",
            type: "callback",
            buttonText: "Refresh",
            callback: () => this.refreshApiDomains(true)
        },
        refreshDomainsOnStart: {
            title: "Refresh Domain List on Startup",
            type: "switch",
            default: true,
        },
        apiDomain: {
            title: "Api Domain",
            type: "select",
            options: [
                { value: 'auto', text: 'Automatic selection' },
                {
                    value: '1',
                },
                {
                    value: '2',
                },
                {
                    value: '3',
                },
                {
                    value: '4',
                },
            ],
            default: "1",
        },
        imageStream: {
            title: "Image Stream",
            type: "select",
            options: [
                { value: 'auto', text: 'Automatic selection' },
                {
                    value: '1',
                },
                {
                    value: '2',
                },
                {
                    value: '3',
                },
                {
                    value: '4',
                },
            ],
            default: "1",
        },
        retestRoutes: {
            title: "Retest and select routes",
            type: "callback",
            buttonText: "Retest",
            callback: () => this.selectRoutes(true)
        },
        favoriteOrder: {
            title: "Favorite Order",
            type: "select",
            options: [
                {
                    value: 'mr',
                    text: 'Add Time',
                },
                {
                    value: 'mp',
                    text: 'Update Time',
                }
            ],
            default: 'mr'
        },
        dailyCheckInTask: {
            title: "Daily Check-in Task",
            type: "switch",
            default: false
        },
        dailyCheckIn: {
            title: "Manual Check-In",
            type: "callback",
            buttonText: "Check-In",
            callback: () => this.dailyCheckIn()
        },
    }

    // [Optional] translations for the strings in this config
    translation = {
        'zh_CN': {
            'No images returned for this chapter. Please retry.': '本章未返回图片，请重试。',
            'Automatic selection': '自动',
            'Retest and select routes': '重新测速择优',
            'Retest': '测速',
            'Both routes are set manually': 'API 和图片分流均已手动固定',
            'Keeping current route': '测速未选出可用线路，沿用当前线路',
            'Refresh Domain List': '刷新域名列表',
            'Refresh': '刷新',
            'Refresh Domain List on Startup': '启动时刷新域名列表',
            'Api Domain': 'Api域名',
            'Image Stream': '图片分流',
            'Favorite Order': '收藏夹排序',
            'Daily Check-in Task': '每日自动签到',
            'Manual Check-In': '手动签到',
            'Check-In': '签到',
            'Add Time': '添加时间',
            'Update Time': '更新时间',
            'All': '全部',
            'Author': '作者',
            'Tag': '标签',
            'Work': '作品',
            'Actor': '角色',
            'View': '浏览量',
        },
        'zh_TW': {
            'No images returned for this chapter. Please retry.': '本章未回傳圖片，請重試。',
            'Automatic selection': '自動',
            'Retest and select routes': '重新測速擇優',
            'Retest': '測速',
            'Both routes are set manually': 'API 和圖片分流均已手動固定',
            'Keeping current route': '測速未選出可用線路，沿用目前線路',
            'Refresh Domain List': '刷新域名列表',
            'Refresh': '刷新',
            'Refresh Domain List on Startup': '啟動時刷新域名列表',
            'Api Domain': 'Api域名',
            'Image Stream': '圖片分流',
            'Favorite Order': '收藏夾排序',
            'Daily Check-in Task': '每日自動簽到',
            'Manual Check-In': '手動簽到',
            'Check-In': '簽到',
            'Add Time': '添加時間',
            'Update Time': '更新時間',
            'All': '全部',
            'Author': '作者',
            'Tag': '標籤',
            'Work': '作品',
            'Actor': '角色',
            'View': '瀏覽量',
        },
    }
}
