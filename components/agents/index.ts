import type { AgentSlug } from "@/lib/types"
import ScholarCharacter from "./ScholarCharacter"
import TraderCharacter from "./TraderCharacter"
import OperatorCharacter from "./OperatorCharacter"

export { ScholarCharacter, TraderCharacter, OperatorCharacter }

export const AGENT_CHARACTERS: Record<
  AgentSlug,
  typeof ScholarCharacter
> = {
  scholar: ScholarCharacter,
  trader: TraderCharacter,
  operator: OperatorCharacter,
}
