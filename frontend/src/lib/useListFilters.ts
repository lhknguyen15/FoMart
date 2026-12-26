import { useSearchParams } from 'react-router'

export function useListFilters() {
  const [params, setParams] = useSearchParams()
  function change(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }
  function id(name: string) {
    const value = Number(params.get(name))
    return Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : undefined
  }
  return { params, change, id, suffix: params.size ? '?' + params.toString() : '',
    clear: () => setParams({}, { replace: true }) }
}
