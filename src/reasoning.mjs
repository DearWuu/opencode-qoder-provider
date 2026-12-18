/**
 * 文件职责：思考档位的唯一口径——模型目录里声明的档位表（id 与 settings）、从调用级 provider 选项里解析档位、
 * 以及档位到 Qoder CLI 参数（`--reasoning-effort` / `--thinking`）的映射。
 * 上游：index.ts 的 buildModelInfos（声明档位）、src/provider 的 doGenerate/doStream（解析档位）、
 *       src/cli 的 buildCliArgs（拼参数）、src/provider 的 execute（经 src/logger 记录档位）。
 * 下游：无（纯函数，不读环境、不起进程）。
 */

/** `--reasoning-effort` 接受的强度档（`qodercli` 1.1.107 的合法值表，不含 `none`）。 */
export const REASONING_EFFORTS = ["low", "medium", "high", "xhigh", "max"]

/** 关闭思考对应的档位 id。 */
export const REASONING_OFF = "none"

/**
 * 模型目录里声明的思考档位，顺序即宿主选择器里的顺序。
 *
 * 调用方：index.ts 的 buildModelInfos。
 *
 * settings 用宿主的通用写法（`thinking` / `reasoningEffort`）：宿主不读这两个键，
 * 会把它们原样放进每次调用的 provider 选项，由本 provider 翻译成 CLI 参数。
 *
 * @returns {Array<{ id: string, settings: Record<string, unknown> }>}
 */
export function reasoningVariants() {
  return [
    { id: REASONING_OFF, settings: { thinking: { type: "disabled" } } },
    ...REASONING_EFFORTS.map((effort) => ({ id: effort, settings: { reasoningEffort: effort } })),
  ]
}

/**
 * 从调用级 provider 选项里解析思考档位。
 *
 * 调用方：src/provider 的 doGenerate/doStream。
 *
 * 只认本 provider 声明的两种写法。其它强度不传 CLI 而是记为 `invalid`：
 * CLI 遇到非法强度会让整次调用失败，这里降级成「按 CLI 默认」并由调用方告警。
 *
 * @param {unknown} settings 宿主传给本次调用的 provider 选项。
 * @returns {{ off?: true, effort?: string, invalid?: string } | undefined} 没有任何档位设置时为 undefined。
 */
export function resolveReasoning(settings) {
  if (settings === null || typeof settings !== "object") return undefined
  const thinking = settings.thinking
  const effort = settings.reasoningEffort
  // 关闭思考优先：同一份设置里同时出现两者时，显式的关闭不该被强度盖掉。
  if (thinking?.type === "disabled" || effort === REASONING_OFF) return { off: true }
  if (effort === undefined || effort === null) return undefined
  return REASONING_EFFORTS.includes(effort) ? { effort } : { invalid: String(effort) }
}

/**
 * 档位 → CLI 参数；没选档位或档位非法时返回空数组，推理水平完全交给 CLI 与模型默认值。
 *
 * 调用方：src/cli 的 buildCliArgs。
 *
 * @param {{ off?: true, effort?: string, invalid?: string } | undefined} reasoning
 * @returns {string[]}
 */
export function reasoningArgs(reasoning) {
  if (reasoning?.off === true) return ["--thinking", "disabled"]
  if (reasoning?.effort !== undefined) return ["--reasoning-effort", reasoning.effort]
  return []
}

/**
 * 调用日志里的档位字段：关闭思考记 `none`，强度记档位名；没选档位时返回 undefined（日志不落该字段）。
 *
 * 调用方：src/provider 的 execute。
 *
 * @param {{ off?: true, effort?: string, invalid?: string } | undefined} reasoning
 * @returns {string | undefined}
 */
export function reasoningLabel(reasoning) {
  if (reasoning?.off === true) return REASONING_OFF
  return reasoning?.effort
}

/**
 * 档位非法时的告警，形状与 AI SDK 的 warning 一致；档位合法或未选时为 undefined。
 *
 * 调用方：src/provider 的 doGenerate/doStream。
 *
 * @param {{ off?: true, effort?: string, invalid?: string } | undefined} reasoning
 * @returns {{ type: "other", message: string } | undefined}
 */
export function invalidReasoningWarning(reasoning) {
  if (reasoning?.invalid === undefined) return undefined
  const allowed = [REASONING_OFF, ...REASONING_EFFORTS].join(", ")
  return {
    type: "other",
    message: `Qoder provider ignored the reasoning effort "${reasoning.invalid}": pass one of ${allowed}.`,
  }
}
