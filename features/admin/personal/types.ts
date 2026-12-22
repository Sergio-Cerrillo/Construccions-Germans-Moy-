export type Employee = {
  id: string
  name: string
  title: string
  hourly: number
  trainingExpiry: string
}

export type Report = {
  id: string
  employeeId: string
  jobId: string
  hours: number
  overtime: number
  allowance: number
  text: string
  incident: string
  status: string
  date: string
}

export type Absence = {
  id: string
  employeeId: string
  start: string
  end: string
  kind: string
  status: string
}

export type PrivateEmployee = { id: string; name: string; title: string | null; active: boolean; profile_id: string | null }
