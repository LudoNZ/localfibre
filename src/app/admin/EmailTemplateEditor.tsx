"use client";

import { useEffect, useRef, useState } from "react";
import type { MachineRecipient, SewingMachine } from "@/lib/sewingMachines";
import {
  DEFAULT_MACHINE_READY_TEMPLATE,
  EmailTemplate,
  TEMPLATE_TOKENS,
  machineReadyEmail,
} from "@/lib/emailTemplates";
import type { AdminApi } from "./machineShared";
import adminStyles from "./Admin.module.css";
import styles from "./MachinesPanel.module.css";

// Made-up example for the preview when no machine has been promised to anyone yet
const EXAMPLE_MACHINE: SewingMachine = {
  id: "example",
  number: 12,
  typeId: "",
  typeName: "Sewing machine",
  brand: "Janome",
  model: "2008",
  serialNumber: "",
  condition: 4,
  comesWith: ["Foot pedal", "Power cord", "Bobbins"],
  notes: "",
  photos: [],
  serviceParts: [],
  serviceLog: [],
  status: "ready",
  recipient: null,
  createdAt: null,
  assignedAt: null,
  repurposedAt: null,
};
const EXAMPLE_RECIPIENT: MachineRecipient = {
  applicationId: null,
  fullName: "Aroha Smith",
  email: "aroha@example.com",
  phone: "",
  area: "",
  groupName: null,
};

const KNOWN = new Set(TEMPLATE_TOKENS.map((t) => t.token.toLowerCase()));

interface Props {
  api: AdminApi;
  template: EmailTemplate;
  // A real machine and person to show the preview with, if there is one
  sample: { machine: SewingMachine; recipient: MachineRecipient } | null;
  onSaved: (template: EmailTemplate) => void;
  onCancel: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

/** Plain-language editor for the "your sewing machine is ready" email */
export default function EmailTemplateEditor({ api, template, sample, onSaved, onCancel, onDirtyChange }: Props) {
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  // Fill-ins go wherever the cursor was last: the subject or the message
  const lastField = useRef<"subject" | "body">("body");

  const dirty = subject !== template.subject || body !== template.body;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const isOriginal =
    subject === DEFAULT_MACHINE_READY_TEMPLATE.subject && body === DEFAULT_MACHINE_READY_TEMPLATE.body;

  const insert = (token: string) => {
    const inSubject = lastField.current === "subject";
    const field = inSubject ? subjectRef.current : bodyRef.current;
    const value = inSubject ? subject : body;
    const start = field?.selectionStart ?? value.length;
    const end = field?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    if (inSubject) setSubject(next);
    else setBody(next);
    // Put the cursor just after what was added
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  // Square brackets that aren't one of the fill-ins (e.g. a typo) go out exactly as typed
  const unknown = [...new Set(`${subject}\n${body}`.match(/\[[^\]\n]+\]/g) ?? [])].filter(
    (t) => !KNOWN.has(t.toLowerCase())
  );

  const example = sample ?? { machine: EXAMPLE_MACHINE, recipient: EXAMPLE_RECIPIENT };
  const preview = machineReadyEmail(example.machine, example.recipient, { subject, body });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) {
      setError("The message can't be empty.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = await api("/api/email-templates", {
        method: "PUT",
        body: JSON.stringify({ machineReady: { subject, body } }),
      });
      onSaved(data.machineReady as EmailTemplate);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className={styles.templateEditor}>
      <p className={styles.templateIntro}>
        This is the email that opens, ready to send, when a machine is ready for someone. Change the words however
        you like. Anything in <strong>[square brackets]</strong> is filled in for each person automatically.
      </p>

      {error && <div className={adminStyles.error}>{error}</div>}

      <div className={styles.templateColumns}>
        <div className={styles.templateFields}>
          <div className={adminStyles.formGroup}>
            <label htmlFor="template-subject">Subject line</label>
            <input
              id="template-subject"
              ref={subjectRef}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              onFocus={() => (lastField.current = "subject")}
              maxLength={300}
            />
          </div>

          <div className={adminStyles.formGroup}>
            <label htmlFor="template-body">Message</label>
            <textarea
              id="template-body"
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onFocus={() => (lastField.current = "body")}
              rows={16}
              className={styles.templateBody}
            />
          </div>

          <div className={styles.tokenPicker}>
            <p className={styles.tokenHeading}>
              Add a fill-in <span>(click one to add it where your cursor is)</span>
            </p>
            <ul className={styles.tokenList}>
              {TEMPLATE_TOKENS.map((t) => (
                <li key={t.token}>
                  <button
                    type="button"
                    className={styles.tokenChip}
                    // Keep the cursor where it is in the text box
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(t.token)}
                  >
                    + {t.label}
                  </button>
                  <span className={styles.tokenHint}>{t.hint}</span>
                </li>
              ))}
            </ul>
          </div>

          {unknown.length > 0 && (
            <p className={styles.templateWarning}>
              {unknown.join(", ")} {unknown.length === 1 ? "isn't a fill-in" : "aren't fill-ins"}, so{" "}
              {unknown.length === 1 ? "it" : "they"}’ll be sent exactly as typed. Check the spelling, or use the
              buttons above.
            </p>
          )}
        </div>

        <div className={styles.templatePreview}>
          <p className={styles.tokenHeading}>
            Preview <span>for {sample ? example.recipient.fullName : "an example person"}</span>
          </p>
          <div className={styles.previewCard}>
            <p className={styles.previewSubject}>
              <span>Subject:</span> {preview.subject}
            </p>
            <div className={styles.previewBody}>{preview.body}</div>
          </div>
        </div>
      </div>

      <div className={styles.templateActions}>
        <button type="submit" className="btn-primary" disabled={saving || !dirty}>
          {saving ? "Saving..." : "Save wording"}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        {!isOriginal && (
          <button
            type="button"
            className={styles.textButton}
            onClick={() => {
              setSubject(DEFAULT_MACHINE_READY_TEMPLATE.subject);
              setBody(DEFAULT_MACHINE_READY_TEMPLATE.body);
            }}
          >
            Go back to the original wording
          </button>
        )}
      </div>
    </form>
  );
}
