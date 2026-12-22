"use client"

import { ArrowUpRight } from "lucide-react"

export function Stat({
  title,
  value,
  detail,
  onClick,
}: {
  title: string
  value: string | number
  detail: string
  onClick?: () => void
}) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag className="a-stat" onClick={onClick}>
      <span>
        {title}
        {onClick && <ArrowUpRight size={15} />}
      </span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </Tag>
  )
}
