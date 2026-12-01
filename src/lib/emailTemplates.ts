import {
  MACHINE_CONDITION_LABELS,
  MachineRecipient,
  SewingMachine,
  machineLabel,
} from "./sewingMachines"

/** The "your sewing machine is ready" email, as admins have worded it */
export interface EmailTemplate {
  subject: string
  body: string
}

export const DEFAULT_MACHINE_READY_TEMPLATE: EmailTemplate = {
  subject: "Your sewing machine is ready – Local Fibre",
  body: [
    "Kia ora [First name],",
    "",
    "Great news, your sewing machine[for group] is ready!",
    "",
    "[Machine details]",
    "",
    "[Photos]",
    "",
    "Pickup is in West Auckland. Please reply to this email to arrange a time that suits you to collect it.",
    "",
    "Ngā mihi,",
    "Local Fibre",
  ].join("\n"),
}

/** The fill-in-the-blanks an admin can drop into the message */
export const TEMPLATE_TOKENS = [
  { token: "[First name]", label: "First name", hint: "Their first name, e.g. Aroha" },
  { token: "[Full name]", label: "Full name", hint: "Their full name, e.g. Aroha Smith" },
  {
    token: "[for group]",
    label: "“for” their group",
    hint: "Adds “ for Te Atatū Sewing Group” when the machine is for a group, otherwise nothing",
  },
  { token: "[Machine]", label: "Machine name", hint: "The machine’s number and name, e.g. #12 Janome 2008" },
  {
    token: "[Machine details]",
    label: "Machine details",
    hint: "A short list: machine, condition, serial number, what comes with it, notes",
  },
  { token: "[Photos]", label: "Photo links", hint: "Links to up to three photos of the machine, if it has any" },
] as const

const MAX_LENGTH = 5000

/** Tidy what an admin sent; anything missing falls back to the original wording */
export function parseEmailTemplate(raw: unknown): EmailTemplate {
  const value = (raw ?? {}) as Partial<Record<keyof EmailTemplate, unknown>>
  const subject = typeof value.subject === "string" ? value.subject.trim().slice(0, 300) : ""
  const body = typeof value.body === "string" ? value.body.replace(/\r\n/g, "\n").slice(0, MAX_LENGTH) : ""
  return {
    subject: subject || DEFAULT_MACHINE_READY_TEMPLATE.subject,
    body: body.trim() ? body : DEFAULT_MACHINE_READY_TEMPLATE.body,
  }
}

function tokenValues(machine: SewingMachine, recipient: MachineRecipient): Record<string, string> {
  const details = [
    `Machine: ${machineLabel(machine)}`,
    machine.condition && `Condition: ${machine.condition}/5 (${MACHINE_CONDITION_LABELS[machine.condition]})`,
    machine.serialNumber && `Serial number: ${machine.serialNumber}`,
    machine.comesWith?.length && `Comes with: ${machine.comesWith.join(", ")}`,
    machine.notes && `Notes: ${machine.notes}`,
  ].filter(Boolean)

  // Photo URLs are long and some mail apps truncate long mailto links
  const photos = machine.photos.length ? ["Photos:", ...machine.photos.slice(0, 3)] : []

  return {
    "first name": recipient.fullName.trim().split(/\s+/)[0] ?? "",
    "full name": recipient.fullName.trim(),
    "for group": recipient.groupName ? ` for ${recipient.groupName}` : "",
    machine: machineLabel(machine),
    "machine details": details.join("\n"),
    photos: photos.join("\n"),
  }
}

/** Swap the [tokens] for this machine and person. Unknown brackets are left as typed. */
function fill(text: string, values: Record<string, string>) {
  return text.replace(/\[([^\]\n]+)\]/g, (match, name: string) => {
    const key = name.trim().toLowerCase()
    return key in values ? values[key] : match
  })
}

/** The finished email for one machine and person */
export function machineReadyEmail(
  machine: SewingMachine,
  recipient: MachineRecipient,
  template: EmailTemplate = DEFAULT_MACHINE_READY_TEMPLATE
) {
  const values = tokenValues(machine, recipient)
  // A line that was only a token with nothing to show (e.g. no photos) disappears,
  // and the blank lines either side collapse into one
  const lines = template.body.split("\n").flatMap((line) => {
    const filled = fill(line, values)
    return line.trim() && !filled.trim() ? [] : [filled]
  })
  const body = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()
  return { to: recipient.email, subject: fill(template.subject, values).trim(), body }
}

/** The same email as a mailto: link, to open in the admin's mail app */
export function machineReadyMailto(
  machine: SewingMachine,
  recipient: MachineRecipient,
  template?: EmailTemplate
) {
  const { to, subject, body } = machineReadyEmail(machine, recipient, template)
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Copy text, falling back to the old way for browsers without the clipboard API */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement("textarea")
    area.value = text
    area.style.position = "fixed"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand("copy")
    area.remove()
    return ok
  }
}
