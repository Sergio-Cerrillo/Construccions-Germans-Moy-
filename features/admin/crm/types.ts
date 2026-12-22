export type Lead = {
  id: string
  name: string
  email: string
  phone: string
  service: string
  message: string
  status: string
  owner: string
  date: string
  history?: {id:string;body:string;date:string;author:string;kind:string}[]
  notes: string[]
}
