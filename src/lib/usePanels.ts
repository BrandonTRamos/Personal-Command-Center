import { useState } from 'react'
import type { CalendarEvent } from '../data/types'

/** Phone panels survive a switch to desktop. Desktop panels live only while that layout is mounted. */
export function usePanels() {
  const [deleteBriefingId, setDeleteBriefingId] = useState<string | null>(null)
  // The add-task sheet, with the due date to start from (today when not given).
  const [adding, setAdding] = useState<{ due?: string } | null>(null)
  // The day Calendar or Today opens on when the other sends it there; tapping either tab opens today.
  const [calendarDay, setCalendarDay] = useState<string>()
  const [openId, setOpenId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  // Global search, and what it opens: an event's sheet, Settings, or an order on its screen (a note goes through noteId).
  const [searching, setSearching] = useState(false)
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [orderFocus, setOrderFocus] = useState<{ id: string } | null>(null)
  return {
    deleteBriefingId,
    setDeleteBriefingId,
    adding,
    setAdding,
    calendarDay,
    setCalendarDay,
    openId,
    setOpenId,
    deleteId,
    setDeleteId,
    clearing,
    setClearing,
    searching,
    setSearching,
    openEvent,
    setOpenEvent,
    settingsOpen,
    setSettingsOpen,
    orderFocus,
    setOrderFocus,
  }
}
