import { expect, test, type Page } from '@playwright/test'
import { z } from 'zod'

const EMPTY_ACCOUNTS = { data: { accounts: [] } }

/**
 * 未配置密钥的平台现在整块隐藏；涉及「有卡布局」的用例需要先伪造一份已配置数据。
 *
 * 只给形状最小的空账号列表：区块卡会渲染空态，但宽度/顺序/滚动这些布局断言
 * 不依赖具体读数，正好不必为每个平台编造完整上游响应。
 */
async function mockConfiguredSections(page: Page): Promise<void> {
  await page.route('**/api/usage*', (route) =>
    route.fulfill({
      json: {
        providers: {
          deepseek: EMPTY_ACCOUNTS,
          volcPlan: EMPTY_ACCOUNTS,
          zhipu: { data: { accounts: [] } },
          aliyun: EMPTY_ACCOUNTS,
          tokenPlan: EMPTY_ACCOUNTS,
          gitee: EMPTY_ACCOUNTS,
          baidu: EMPTY_ACCOUNTS,
          openrouter: EMPTY_ACCOUNTS,
          plans: { data: { plans: [], configured: 0 } },
          newapi: EMPTY_ACCOUNTS,
          subapi: EMPTY_ACCOUNTS,
          stepfun: EMPTY_ACCOUNTS,
          siliconflow: EMPTY_ACCOUNTS,
          novita: EMPTY_ACCOUNTS,
        },
        fetchedAt: Date.now(),
      },
    }),
  )
}

/**
 * E2E 冒烟（Seam C）：无任何 provider key 的 vp dev 上验证
 * 接口连通、空态渲染、响应式重排、暗色切换、回到顶部。
 */
test.describe('dashboard smoke', () => {
  test('api status returns 200 and providers report unconfigured', async ({ request }) => {
    const res = await request.get('/api/status')
    expect(res.status()).toBe(200)
    const body = z
      .object({
        providers: z.record(z.string(), z.object({ configured: z.boolean(), count: z.number() })),
      })
      .parse(await res.json())
    for (const provider of Object.values(body.providers)) {
      expect(provider.configured).toBe(false)
      expect(provider.count).toBe(0)
    }
  })

  /**
   * issue #23 的核心不变量：10 个平台的读数合并进 1 封信封，且**仍按平台独立容错**。
   *
   * 密封环境没有任何密钥，因此整封信封必须是 200 —— 若哪天有人把某个 provider 的失败
   * 冒泡到外层，这里是第一道会变红的锁（历史 bug：同一账号的多个子查询共用一个
   * `Promise.all`，任一子接口 500 就把该账号其余数据全部丢掉）。
   */
  test('usage endpoint folds all providers into one 200 envelope', async ({ request }) => {
    const res = await request.get('/api/usage')
    expect(res.status()).toBe(200)
    const body = z
      .object({
        providers: z.record(z.string(), z.record(z.string(), z.unknown())),
        fetchedAt: z.number(),
      })
      .parse(await res.json())

    // 键集合被契约锁死：少一个说明 provider 被静默丢弃
    // （历史 bug：成对凭据没进 INCOMPLETE_VARS 时整对被丢弃 → 卡片无声消失）
    expect(Object.keys(body.providers).toSorted()).toEqual([
      'aliyun',
      'baidu',
      'deepseek',
      'gitee',
      'newapi',
      'novita',
      'openrouter',
      'plans',
      'siliconflow',
      'stepfun',
      'subapi',
      'tokenPlan',
      'volcPlan',
      'zhipu',
    ])

    for (const [name, slice] of Object.entries(body.providers)) {
      if (name === 'plans') {
        // 套餐类没有「未配置」错误态：空列表 + configured=0 就是中性空态；
        // 前端据此整块不渲染，而不是画一张「未配置」卡
        expect(slice.data).toEqual({ plans: [], configured: 0 })
        continue
      }
      expect(slice.data, `${name} 不该有数据`).toBeUndefined()
      expect(slice.code, `${name} 的错误码`).toBe('NOT_CONFIGURED')
      expect(String(slice.error), `${name} 的错误文案`).toContain('未配置')
    }
  })

  /**
   * 明细级读数接口**故意不合入** `/api/usage`：并入会让一次明细刷新连带拉取
   * 全部平台。它保留独立端点，因此未配置时仍是端点级 503（不是切片）。
   */
  test('volc inference endpoint reports NOT_CONFIGURED without erroring out', async ({
    request,
  }) => {
    const res = await request.get('/api/volc/inference-usage')
    expect(res.status()).toBe(503)
    const body = z.object({ error: z.object({ code: z.string() }) }).parse(await res.json())
    expect(body.error.code).toBe('NOT_CONFIGURED')
  })

  test('subscription tab hides platforms that have no configured key', async ({ page }) => {
    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: '套餐订阅' }).click()
    await expect(page.getByText('未配置任何订阅平台密钥').first()).toBeVisible({
      timeout: 30_000,
    })
    // 未配置的订阅平台不再出卡（连兜底空态卡也不渲染）
    await expect(page.locator('#anchor-plans')).toHaveCount(0)
    await expect(page.locator('#anchor-volc-plan')).toHaveCount(0)
  })

  test('扩展平台 Tab 已移除，未配置的余额平台也不出卡', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.t-menu__item', { hasText: '扩展平台' })).toHaveCount(0)

    await page.locator('.t-menu__item', { hasText: '余额账户' }).click()
    await expect(page.getByText('未配置任何余额平台密钥').first()).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.locator('#anchor-openrouter')).toHaveCount(0)
    await expect(page.locator('#anchor-extras')).toHaveCount(0)
  })

  test('overview is the default tab with alert, reset and nav cards', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('套餐订阅')).toBeVisible()
    await expect(page.getByText('额度预警')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('最近重置')).toBeVisible()
    await expect(page.getByText('平台导航（点击直达）')).toBeVisible()
    // 无密钥密封环境：展示未配置空态而非错误墙
    await expect(page.getByText('未配置任何平台密钥').first()).toBeVisible()
  })

  test('header shows the last update and the next auto-refresh time', async ({ page }) => {
    await page.goto('/')
    const stamp = page.locator('.last-updated')
    await expect(stamp).toContainText('更新于', { timeout: 30_000 })
    await expect(stamp).toContainText('下次刷新')
    // 自动刷新默认开启：应给出具体时刻（精确到分钟，全站统一不再出现秒）
    // 断言落在 .num 上：文案被拆成多个 span 后，标签与时间之间的空白由 CSS gap 提供，
    // 不再存在于 textContent 里（写在整段文案上的空格断言会随结构微调而腐坏）
    await expect(page.locator('.last-updated .num').last()).toHaveText(/^\d{1,2}:\d{2}$/)
  })

  test('platform cards offer a new-tab 可用模型 docs link', async ({ page }) => {
    await page.route('**/api/usage*', (route) =>
      route.fulfill({
        json: {
          providers: {
            deepseek: {
              data: {
                accounts: [
                  {
                    keyHint: 'sk-1****6421',
                    isAvailable: true,
                    balances: [{ currency: 'CNY', total: 7.97, granted: 0, toppedUp: 7.97 }],
                  },
                ],
              },
            },
          },
          fetchedAt: Date.now(),
        },
      }),
    )

    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: '余额账户' }).click()
    // 链接按平台名自动解析，不依赖有没有读数
    const link = page.locator('#anchor-deepseek a.models-link')
    await expect(link).toBeVisible({ timeout: 30_000 })
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('href', /deepseek/)
  })

  test('nav card click jumps to anchored section in the right tab', async () => {
    test.skip(true, 'needs configured providers; hermetic env has no nav cards')
  })

  test('page renders header, tabs and empty states without crashing', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('LLM 用量监控', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('套餐订阅')).toBeVisible()
    // 默认总览 Tab；切到套餐订阅验证区块空态
    await page.locator('.t-menu__item', { hasText: '套餐订阅' }).click()
    // 未配置密钥 → 不出平台卡，只保留一条中性说明
    await expect(page.getByText('未配置任何订阅平台密钥').first()).toBeVisible({
      timeout: 30_000,
    })
  })
  /**
   * 页脚的仓库外链是新用户唯一的「找源码」出口。
   * 锁三点：地址、`target="_blank"`（否则从仪表盘点走就回不来了）、
   * 以及 `rel` 里的 noreferrer（少了它，被打开的页面能通过 window.opener
   * 反向操纵本站，而本站页面上正摆着余额读数）。
   */
  test('footer links to the GitHub repository in a new tab', async ({ page }) => {
    await page.goto('/')
    const repo = page.locator('.app-footer a[href^="https://github.com/"]')
    await expect(repo).toBeVisible()
    await expect(repo).toHaveAttribute('href', 'https://github.com/KS-OTO/tracking-llm-plan-usage')
    await expect(repo).toHaveAttribute('target', '_blank')
    await expect(repo).toHaveAttribute('rel', 'noopener noreferrer')
  })

  test('tab switching exposes the balance tab empty state', async ({ page }) => {
    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: '余额账户' }).click()
    await expect(page.getByText('未配置任何余额平台密钥').first()).toBeVisible({
      timeout: 30_000,
    })
  })

  test('new provider cards render mocked Command Code and Sub2API slices', async ({ page }) => {
    const notConfigured = { error: '未配置', code: 'NOT_CONFIGURED' }
    await page.route('**/api/status*', (route) =>
      route.fulfill({ json: { providers: {}, now: Date.now() } }),
    )
    await page.route('**/api/volc/inference-usage*', (route) =>
      route.fulfill({ json: { accounts: [] } }),
    )
    await page.route('**/api/usage*', (route) =>
      route.fulfill({
        json: {
          providers: {
            deepseek: notConfigured,
            volcPlan: notConfigured,
            zhipu: notConfigured,
            aliyun: notConfigured,
            tokenPlan: notConfigured,
            gitee: notConfigured,
            baidu: notConfigured,
            openrouter: notConfigured,
            newapi: notConfigured,
            siliconflow: notConfigured,
            novita: notConfigured,
            stepfun: notConfigured,
            plans: {
              data: {
                configured: 1,
                plans: [
                  {
                    provider: 'Command Code',
                    accounts: [
                      {
                        keyHint: 'sk-c****code',
                        provider: 'Command Code',
                        plan: 'individual-goat',
                        windows: [
                          {
                            window: 'fiveHour',
                            percent: 10,
                            resetTime: 0,
                            used: 1,
                            total: 10,
                            unit: 'credits',
                          },
                        ],
                        balance: { remaining: 70, unit: 'credits', label: 'Credit balance' },
                      },
                    ],
                  },
                ],
              },
            },
            subapi: {
              data: {
                accounts: [
                  {
                    keyHint: 'sub****key',
                    provider: 'Sub2API',
                    consoleUrl: 'https://sub.example.com',
                    balance: null,
                    unit: 'USD',
                    plan: 'Ultra',
                  },
                ],
              },
            },
          },
          fetchedAt: Date.now(),
        },
      }),
    )

    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: '套餐订阅' }).click()
    await expect(page.locator('#anchor-plans-command-code')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('#anchor-plans-command-code')).toContainText('1 / 10 credits')

    // 控制台入口在详情弹窗标题行；窗口条已含明细，不再重复「窗口明细」表
    await page.locator('#anchor-plans-command-code .detail-trigger').first().click()
    const commandDialog = page.locator('.t-dialog__ctx:visible').last()
    await expect(commandDialog.locator('.t-dialog__header-content a')).toHaveAttribute(
      'href',
      'https://commandcode.ai/settings/billing',
    )
    await expect(commandDialog).not.toContainText('窗口明细')
    await expect(commandDialog).not.toContainText('平台')
    await commandDialog.locator('.t-dialog__close').click()

    await page.locator('.t-menu__item', { hasText: '余额账户' }).click()
    await expect(page.locator('#anchor-subapi')).toBeVisible()
    await expect(page.locator('#anchor-subapi')).toContainText('Ultra（不限量）')

    // Sub2API 是自托管站点：控制台地址由服务端下发，仍落在标题行
    await page.locator('#anchor-subapi .detail-trigger').first().click()
    const subDialog = page.locator('.t-dialog__ctx:visible').last()
    await expect(subDialog.locator('.t-dialog__header-content a')).toHaveAttribute(
      'href',
      'https://sub.example.com',
    )
    await subDialog.locator('.t-dialog__close').click()
  })

  test('pay-as-you-go Zhipu account stays out of the subscription tab', async ({ page }) => {
    await page.route('**/api/usage*', (route) =>
      route.fulfill({
        json: {
          providers: {
            zhipu: {
              data: {
                accounts: [
                  {
                    keyHint: 'befd****k5bv',
                    codingPlan: {
                      data: { level: '', windows: [], scope: 'personal', noPlan: true },
                    },
                    balance: {
                      data: {
                        availableBalance: 56.7,
                        balance: 56.7,
                        rechargeAmount: 0,
                        giveAmount: 56.7,
                        creditStatus: 'NOT_OPEN',
                      },
                    },
                    packages: { data: [] },
                  },
                ],
              },
            },
          },
          fetchedAt: Date.now(),
        },
      }),
    )

    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: '套餐订阅' }).click()
    // 没有 Coding Plan 账号 → 套餐卡整块不出现，只剩 Tab 级空态
    await expect(page.getByText('未配置任何订阅平台密钥').first()).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.locator('#anchor-zhipu')).toHaveCount(0)

    await page.locator('.t-menu__item', { hasText: '余额账户' }).click()
    const card = page.locator('#anchor-zhipu-balance')
    await expect(card).toBeVisible()
    // 文案只有一份「未订阅（按量付费）」，不再作为读数与「生效资源包 0」并排
    await expect(card.getByText('未订阅（按量付费）')).toBeVisible()
    await expect(card.getByText('Coding Plan', { exact: true })).toHaveCount(0)
  })

  test('dark mode toggle switches root theme attribute and persists', async ({ page }) => {
    await page.goto('/')
    const html = page.locator('html')
    await expect(html).not.toHaveAttribute('theme-mode', 'dark')

    await page.getByRole('button', { name: '切换为深色模式' }).click()
    await expect(html).toHaveAttribute('theme-mode', 'dark')

    await page.reload()
    await expect(html).toHaveAttribute('theme-mode', 'dark')

    // 切回浅色，避免污染后续用例的 localStorage
    await page.getByRole('button', { name: '切换为浅色模式' }).click()
    await expect(html).not.toHaveAttribute('theme-mode', 'dark')
  })

  /**
   * 布局回归：卡片宽度只能由 assets/layout.css 的网格原语决定。
   * 断言的是「不变量」而不是具体像素值，因此对断点调整保持鲁棒。
   *
   * 锁定两个历史 bug：
   * 1) .app-main 用 `margin:0 auto` 在 t-layout（flex column）下压过了 align-items:stretch，
   *    主容器退化为「按内容收缩」——1440 视口实测仅 1046px，内层网格随之整体塌陷
   *    （扩展平台卡片只剩 232px）。修复：显式 width:100%。
   * 2) 早期用 t-row/t-col 按 24 列书写，而 TDesign 栅格是 12 列，所有断点错位一倍，
   *    同一屏里同时出现满宽卡 / 2-3 卡 / 2 卡，且同排卡片宽度对不齐。
   */
  test('responsive: shell fills viewport and same-row cards share one width', async ({ page }) => {
    await mockConfiguredSections(page)
    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: '套餐订阅' }).click()
    await expect(page.locator('#anchor-volc-plan')).toBeVisible({ timeout: 30_000 })

    const shell = page.locator('.app-main')
    /**
     * 可见网格单元的取整宽度（v-show 隐藏面板里的元素 offsetParent 为 null，需排除）。
     * `.grid-span-all` 单元被设计成独占整行（多 Key 卡），宽度天然等于整行，不参与「等宽」比较。
     */
    const cellWidths = (): Promise<number[]> =>
      page.$$eval<number[], HTMLElement>('.grid-sections > *:not(.grid-span-all)', (nodes) =>
        nodes
          .filter((node) => node.offsetParent !== null)
          .map((node) => Math.round(node.getBoundingClientRect().width)),
      )
    const shellWidth = async (): Promise<number> =>
      Math.round((await shell.boundingBox())?.width ?? 0)

    // 桌面 1440：外壳撑满视口（未被内容宽度收缩），同 Tab 内区块卡一律等宽
    await page.setViewportSize({ width: 1440, height: 900 })
    expect(await shellWidth()).toBe(1440)
    const desktop = await cellWidths()
    expect(desktop.length).toBeGreaterThan(1)
    expect(new Set(desktop).size).toBe(1)

    // 总览 Tab 曾是同排不等宽的重灾区（旧写 `:lg="10"` / `:lg="7"` / `:lg="7"`
    // 在 12 列栅格下等于 83% / 58% / 58%），单独锁一遍
    await page.locator('.t-menu__item', { hasText: '总览' }).click()
    await expect(page.getByText('平台导航（点击直达）')).toBeVisible({ timeout: 30_000 })
    const overview = await cellWidths()
    expect(overview.length).toBe(3)
    expect(new Set(overview).size).toBe(1)

    // 平板 1024：两列，仍然等宽
    await page.locator('.t-menu__item', { hasText: '套餐订阅' }).click()
    await expect(page.locator('#anchor-volc-plan')).toBeVisible()
    await page.setViewportSize({ width: 1024, height: 900 })
    const tablet = await cellWidths()
    expect(new Set(tablet).size).toBe(1)

    // 手机 375：单列，卡片必须撑满容器内容宽（视口减去左右 24px 内边距）
    await page.setViewportSize({ width: 375, height: 667 })
    expect(await shellWidth()).toBe(375)
    await expect(page.getByText('LLM 用量监控', { exact: true }).first()).toBeVisible()
    const mobile = await cellWidths()
    expect(new Set(mobile).size).toBe(1)
    // 断言「撑满主容器内容宽」而不是写死 375-2*24：窄屏左右留白由 layout.css
    // 的 --app-gutter 控制（手机 12px / 平板 16px / 桌面 24px），写死会随断点改动而腐坏
    const contentWidth = await page.evaluate(() => {
      const main = document.querySelector('.app-main')
      if (main === null) {
        throw new Error('.app-main not found')
      }
      const style = getComputedStyle(main)
      return Math.round(
        main.clientWidth -
          Number.parseFloat(style.paddingLeft) -
          Number.parseFloat(style.paddingRight),
      )
    })
    expect(mobile[0]).toBe(contentWidth)
  })

  test('navbar stays inside the viewport on phone and tablet', async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.t-head-menu')

    /**
     * 逐视口量测导航几何。
     * 不能写成「for 循环里 await」：`setViewportSize` 必须串行，而循环内 await 会被
     * `no-await-in-loop` 拦下。这里把三档视口的量测**显式展开**（三次顺序调用），
     * 之后的断言循环里不再有 await。
     */
    const measure = async (width: number) => {
      await page.setViewportSize({ width, height: 900 })
      return await page.evaluate((viewportWidth) => {
        // evaluate 的回调必须自包含（会被序列化进浏览器），因此不抽辅助函数，
        // 改成「一次性收集目标元素 → 按下标分配」，顺带避开 map 里展开对象
        const tabs = [...document.querySelectorAll('.t-menu__item')]
        const boxed = [
          ...tabs,
          ...document.querySelectorAll('.t-menu__operations'),
          ...document.querySelectorAll('.app-menu button'),
        ].map((el) => {
          const r = el.getBoundingClientRect()
          return {
            text: (el.textContent || '').trim(),
            right: Math.round(r.right),
            width: Math.round(r.width),
          }
        })
        return {
          overflow: document.documentElement.scrollWidth - viewportWidth,
          tabs: boxed.slice(0, tabs.length),
          ops: boxed[tabs.length] ?? null,
          refresh: boxed[tabs.length + 1] ?? null,
        }
      }, width)
    }

    const measured = [
      { vw: 320, data: await measure(320) },
      { vw: 375, data: await measure(375) },
      { vw: 768, data: await measure(768) },
    ]

    for (const { vw, data } of measured) {
      // 整体不横向溢出（旧实现在 375 下菜单实宽 792px、操作区整块被裁到屏幕外）
      expect(data.overflow, `${vw}px 横向溢出`).toBeLessThanOrEqual(0)

      // 三个 Tab 一个都不能少、不能被裁到屏幕外
      expect(data.tabs.map((tab) => tab.text)).toEqual(['总览', '套餐订阅', '余额账户'])
      for (const tab of data.tabs) {
        expect(tab.width, `${vw}px ${tab.text} 宽度`).toBeGreaterThan(0)
        expect(tab.right, `${vw}px ${tab.text} 右边界`).toBeLessThanOrEqual(vw + 1)
      }

      // 操作区（时间文案 / 主题 / 刷新）必须在视口内
      expect(data.ops, `${vw}px 操作区`).not.toBeNull()
      expect(data.ops?.right ?? Infinity, `${vw}px 操作区右边界`).toBeLessThanOrEqual(vw + 1)
      expect(data.ops?.width ?? 0, `${vw}px 操作区宽度`).toBeGreaterThan(0)
      expect(data.refresh, `${vw}px 刷新按钮`).not.toBeNull()
      expect(data.refresh?.right ?? Infinity, `${vw}px 刷新按钮右边界`).toBeLessThanOrEqual(vw + 1)
    }
  })

  /**
   * 端点收敛不变量（issue #23）：13 个端点砍到 3 个之后，旧端点必须真的不存在。
   * 少了这道锁，将来「顺手加回一个端点」不会有任何测试变红 ——
   * 而每个多出来的端点都直接变成边缘云上的唤醒次数与账单。
   */
  test('consolidated endpoints are gone, unknown api paths answer 404', async ({ request }) => {
    const paths = [
      '/api/deepseek/balance',
      '/api/aliyun/tokenplan',
      '/api/openrouter/balance',
      '/api/gitee/balance',
      '/api/extras',
      '/api/plans',
      '/api/newapi',
    ]
    const results = await Promise.all(
      paths.map(async (path) => {
        const res = await request.get(path)
        return { path, status: res.status(), body: await res.json() }
      }),
    )
    for (const { path, status, body } of results) {
      expect(status, path).toBe(404)
      const parsed = z.object({ error: z.object({ code: z.string() }) }).parse(body)
      expect(parsed.error.code, path).toBe('NOT_FOUND')
    }
  })

  test('back-to-top appears after scrolling and returns to top', async ({ page }) => {
    await mockConfiguredSections(page)
    await page.goto('/')
    await page.setViewportSize({ width: 375, height: 667 })
    // 余额 Tab 的平台多，足够把页面撑到可滚动高度
    await page.locator('.t-menu__item', { hasText: '余额账户' }).click()
    await expect(page.locator('#anchor-deepseek')).toBeVisible({ timeout: 30_000 })
    await page.mouse.wheel(0, 2000)
    const backTop = page.locator('.t-back-top')
    await expect(backTop).toBeVisible({ timeout: 10_000 })
    await backTop.click()
    // 回顶后按钮消失
    await expect(backTop).toBeHidden({ timeout: 10_000 })
  })
})

/**
 * 英文关键路径：浏览器 locale=en-US 时自动进入英语，切换按钮与持久化正常，
 * 且壳层 / 空态 / 平台名均不含残留中文。
 */
test.describe('english locale', () => {
  test.use({ locale: 'en-US' })

  test('auto-detects en-US, renders English shell, and toggles back to zh-CN', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US')
    await expect(page.locator('.t-menu__item', { hasText: 'Overview' })).toBeVisible()
    await expect(page.locator('.t-menu__item', { hasText: 'Plans' })).toBeVisible()
    await expect(page.locator('.t-menu__item', { hasText: 'Balances' })).toBeVisible()
    await expect(page.getByText('No provider keys configured').first()).toBeVisible()

    await page.locator('.app-locale-button').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect(page.locator('.t-menu__item', { hasText: '总览' })).toBeVisible()
    const stored = await page.evaluate(() => localStorage.getItem('llm-usage-locale'))
    expect(stored).toBe('zh-CN')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  })

  test('configured sections render English titles and empty hints', async ({ page }) => {
    await mockConfiguredSections(page)
    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: 'Plans' }).click()
    await expect(page.getByText('Volcano Ark Agent Plan').first()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Alibaba Cloud Token Plan').first()).toBeVisible()
    await page.locator('.t-menu__item', { hasText: 'Balances' }).click()
    await expect(page.getByText('DeepSeek Balance').first()).toBeVisible()
    await expect(page.getByText('Alibaba Cloud Resource Packs').first()).toBeVisible()
  })
})

/**
 * 真实读数下的英文弹窗验收：适配器中英混排（详情/额度窗口/读数/币种拆分/
 * 倒计时/表格单元格）曾多次漏译，这里用最小可得的 DeepSeek 读数把整条渲染链路锁住。
 */
test.describe('english locale detail dialog', () => {
  test.use({ locale: 'en-US' })

  test('renders detail dialog without app-generated Chinese', async ({ page }) => {
    await page.route('**/api/status*', (route) =>
      route.fulfill({
        json: { providers: { deepseek: { configured: true, count: 1 } }, now: Date.now() },
      }),
    )
    await page.route('**/api/volc/inference-usage*', (route) =>
      route.fulfill({ json: { accounts: [] } }),
    )
    await page.route('**/api/usage*', (route) =>
      route.fulfill({
        json: {
          providers: {
            deepseek: {
              data: {
                accounts: [
                  {
                    keyHint: 'sk-0****cdef',
                    label: 'Main',
                    isAvailable: true,
                    balances: [{ currency: 'CNY', total: 110, granted: 10, toppedUp: 100 }],
                  },
                ],
              },
            },
          },
          fetchedAt: Date.now(),
        },
      }),
    )
    await page.goto('/')
    await page.locator('.t-menu__item', { hasText: 'Balances' }).click()
    await expect(page.getByText('DeepSeek Balance').first()).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.detail-trigger').first()).toHaveText('Details')
    await page.locator('.detail-trigger').first().click()
    const dialog = page.locator('.t-dialog')
    await expect(dialog).toBeVisible()
    const text = await dialog.innerText()
    expect(text).not.toMatch(/[一-鿿]/)
    expect(text).toContain('CNY top-up')
    expect(text).toContain('CNY bonus')
  })
})
