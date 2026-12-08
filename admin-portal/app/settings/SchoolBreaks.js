'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Parse at local midnight, not as a bare YYYY-MM-DD, which JS reads as UTC and would
// show the previous day for anyone behind it.
function formatDate(day) {
  return new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

function formatRange(startsOn, endsOn) {
  return `${formatDate(startsOn)} – ${formatDate(endsOn)}`
}

function resumesOn(endsOn) {
  // endsOn is the last day of the break; the school resumes the following day.
  const d = new Date(`${endsOn}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function SchoolBreaks({ breaks, today, parentCount }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [startsOn, setStartsOn] = useState('')
  const [endsOn, setEndsOn] = useState('')
  // Off by default: an announcement is irreversible and costs one SMS per parent,
  // so it goes out only when the admin deliberately turns it on for dates they have
  // already decided on — never as a side effect of saving a break.
  const [notifyParents, setNotifyParents] = useState(false)
  const [notifyingId, setNotifyingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function handleAdd(e) {
    e.preventDefault()

    // Saving a break and announcing it are two different decisions. Announcing is
    // irreversible and school-wide, so it gets the same confirmation as the button on
    // an existing break rather than riding along silently with the save.
    if (notifyParents && parentCount > 0) {
      const ok = window.confirm(
        `Text all ${parentCount} parent${parentCount === 1 ? '' : 's'} about "${name.trim()}"?\n\n` +
        `Break starts: ${formatDate(startsOn)}\n` +
        `School resumes: ${resumesOn(endsOn)}\n\n` +
        `This can only be sent once. Check the dates before continuing.`
      )
      if (!ok) return
    }

    setError('')
    setNotice('')
    setSaving(true)
    const res = await fetch('/api/settings/breaks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), startsOn, endsOn, notifyParents }),
    })
    const data = await res.json()
    setSaving(false)
    if (!res.ok) { setError(data.error ?? 'Something went wrong'); return }
    setNotice(data.notifying
      ? `Break saved. Texting ${data.notifying} parent${data.notifying === 1 ? '' : 's'} now.`
      : 'Break saved. Parents were not notified.')
    setName(''); setStartsOn(''); setEndsOn('')
    router.refresh()
  }

  async function handleNotify(b) {
    // Irreversible and school-wide, so make the admin confirm the dates they are
    // about to put in every parent's hand.
    const resumes = resumesOn(b.endsOn)
    const ok = window.confirm(
      `Text all ${parentCount} parents about "${b.name}"?\n\n` +
      `Break starts: ${formatDate(b.startsOn)}\n` +
      `School resumes: ${resumes}\n\n` +
      `This can only be sent once. Check the dates before continuing.`
    )
    if (!ok) return

    setError('')
    setNotice('')
    setNotifyingId(b.id)
    const res = await fetch(`/api/settings/breaks/${b.id}/notify`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    setNotifyingId(null)
    if (!res.ok) { setError(data.error ?? 'Could not send the announcement'); return }
    setNotice(`Texting ${data.notifying} parent${data.notifying === 1 ? '' : 's'} about ${b.name}.`)
    router.refresh()
  }

  async function handleDelete(id) {
    setError('')
    const res = await fetch(`/api/settings/breaks/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Could not remove that break')
      return
    }
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-5">
      {breaks.length > 0 && (
        <ul className="flex flex-col gap-2">
          {breaks.map(b => {
            const active = today >= b.startsOn && today <= b.endsOn
            const past = today > b.endsOn
            return (
              <li
                key={b.id}
                className="flex items-start gap-3 bg-surface-container border border-outline-variant rounded-xl px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-on-surface flex items-center gap-2 flex-wrap">
                    <span className="font-medium">{b.name}</span>
                    {active && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-primary text-on-primary">
                        Alerts paused now
                      </span>
                    )}
                    {past && <span className="text-xs text-on-surface-variant">Finished</span>}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {formatRange(b.startsOn, b.endsOn)} · resumes {resumesOn(b.endsOn)}
                  </p>
                  <p className="text-xs mt-1">
                    {b.notifiedAt
                      ? <span className="text-on-surface-variant">
                          Parents notified {new Date(b.notifiedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      : <button
                          type="button"
                          onClick={() => handleNotify(b)}
                          disabled={notifyingId === b.id || parentCount === 0}
                          className="text-primary hover:underline disabled:opacity-50 disabled:no-underline"
                        >
                          {notifyingId === b.id ? 'Sending…' : 'Notify parents'}
                        </button>
                    }
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(b.id)}
                  className="text-xs text-error hover:underline shrink-0 mt-0.5"
                >
                  Remove
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <form onSubmit={handleAdd} className="flex flex-col gap-4">
        <div>
          <label className="block text-sm text-on-surface-variant mb-1">Break name</label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Christmas Break"
            required
            maxLength={60}
            className="w-full bg-surface-container border border-outline-variant rounded-xl px-4 py-2.5 outline-none focus:border-primary"
          />
        </div>

        <div className="flex gap-3 flex-wrap">
          <div>
            <label className="block text-sm text-on-surface-variant mb-1">First day of break</label>
            <input
              type="date"
              value={startsOn}
              onChange={e => setStartsOn(e.target.value)}
              required
              className="bg-surface-container border border-outline-variant rounded-xl px-4 py-2.5 outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-sm text-on-surface-variant mb-1">Last day of break</label>
            <p className="sr-only">School resumes the next day.</p>
            <input
              type="date"
              value={endsOn}
              min={startsOn || undefined}
              onChange={e => setEndsOn(e.target.value)}
              required
              className="bg-surface-container border border-outline-variant rounded-xl px-4 py-2.5 outline-none focus:border-primary"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={notifyParents}
            onChange={e => setNotifyParents(e.target.checked)}
            className="mt-0.5 size-4 accent-primary shrink-0"
          />
          <span className="text-sm text-on-surface">
            Text parents the break dates now
            <span className="block text-xs text-on-surface-variant mt-0.5">
              {parentCount > 0
                ? `One SMS to each of your ${parentCount} parent${parentCount === 1 ? '' : 's'}, saying when the break starts and when school resumes.`
                : 'No parents on file yet — nothing will be sent.'}
              {parentCount > 0 && ' Can only be sent once per break, so check the dates first.'}
            </span>
          </span>
        </label>

        {error && <p className="text-error text-sm">{error}</p>}
        {notice && <p className="text-success text-sm">{notice}</p>}

        <button
          type="submit"
          disabled={saving}
          className="self-start px-5 py-2.5 rounded-xl bg-primary text-on-primary font-bold disabled:opacity-50 transition-opacity hover:opacity-90"
        >
          {saving ? 'Adding…' : 'Add break'}
        </button>
      </form>
    </div>
  )
}
