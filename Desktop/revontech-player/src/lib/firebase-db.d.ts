declare module 'firebase/database' {
  export function getDatabase(app?: any, url?: string): any
  export function ref(db: any, path?: string): any
  export function get(query: any): Promise<any>
  export function set(ref: any, value: any): Promise<void>
  export function push(parent: any, value?: any): any
  export function remove(ref: any): Promise<void>
  export function update(ref: any, values: any): Promise<void>
}
