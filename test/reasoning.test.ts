/**
 * 文件职责：思考档位口径的单测——档位表、调用级选项解析、CLI 参数映射与非法值告警。
 * 上游：无（由测试运行器直接执行）。
 * 下游：src/reasoning.mjs；纯函数，不起 CLI、不调模型。
 */
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  REASONING_EFFORTS,
  REASONING_OFF,
  invalidReasoningWarning,
  reasoningArgs,
  reasoningLabel,
  reasoningVariants,
  resolveReasoning,
} from "../src/reasoning.mjs"

test("reasoningVariants declares thinking off plus every CLI effort in order", () => {
  const variants = reasoningVariants()
  assert.deepEqual(variants.map((variant) => variant.id), [REASONING_OFF, ...REASONING_EFFORTS])
  assert.deepEqual(variants[0]!.settings, { thinking: { type: "disabled" } })
  for (const variant of variants.slice(1)) {
    assert.deepEqual(variant.settings, { reasoningEffort: variant.id })
  }
})

test("every declared variant resolves back to its own id", () => {
  for (const variant of reasoningVariants()) {
    assert.equal(reasoningLabel(resolveReasoning(variant.settings)), variant.id)
  }
})

test("resolveReasoning ignores call options that carry no reasoning setting", () => {
  assert.equal(resolveReasoning(undefined), undefined)
  assert.equal(resolveReasoning(null), undefined)
  assert.equal(resolveReasoning("high"), undefined)
  assert.equal(resolveReasoning({}), undefined)
  assert.equal(resolveReasoning({ timeout: 5 }), undefined)
  // 只认「关闭思考」：开启 / 自适应不是本 provider 声明的档位，交给 CLI 默认。
  assert.equal(resolveReasoning({ thinking: { type: "adaptive" } }), undefined)
  assert.equal(resolveReasoning({ reasoningEffort: null }), undefined)
})

test("resolveReasoning keeps an unknown effort as invalid instead of passing it to the CLI", () => {
  assert.deepEqual(resolveReasoning({ reasoningEffort: "ultra" }), { invalid: "ultra" })
  assert.deepEqual(resolveReasoning({ reasoningEffort: 3 }), { invalid: "3" })
})

test("turning thinking off wins over an effort in the same settings", () => {
  assert.deepEqual(resolveReasoning({ thinking: { type: "disabled" }, reasoningEffort: "high" }), { off: true })
  assert.deepEqual(resolveReasoning({ reasoningEffort: REASONING_OFF }), { off: true })
})

test("reasoningArgs maps off and effort onto the CLI flags and passes nothing otherwise", () => {
  assert.deepEqual(reasoningArgs(resolveReasoning({ thinking: { type: "disabled" } })), ["--thinking", "disabled"])
  assert.deepEqual(reasoningArgs(resolveReasoning({ reasoningEffort: "xhigh" })), ["--reasoning-effort", "xhigh"])
  assert.deepEqual(reasoningArgs(resolveReasoning({})), [])
  assert.deepEqual(reasoningArgs(resolveReasoning({ reasoningEffort: "ultra" })), [])
  assert.deepEqual(reasoningArgs(undefined), [])
})

test("the invalid warning names the rejected effort and the accepted ones", () => {
  const warning = invalidReasoningWarning(resolveReasoning({ reasoningEffort: "ultra" }))!
  assert.equal(warning.type, "other")
  assert.match(warning.message, /"ultra"/)
  assert.match(warning.message, /none, low, medium, high, xhigh, max/)
  assert.equal(invalidReasoningWarning(resolveReasoning({ reasoningEffort: "low" })), undefined)
  assert.equal(invalidReasoningWarning(undefined), undefined)
})
