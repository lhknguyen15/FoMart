import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { v7 } from 'uuid'
import { z } from 'zod'
import { confirmOrder, lookupOrder, type OrderDetail, type OrderRequest } from '../../../api/purchasing'
import { ApiError } from '../../../api/types'
import { forget, pendingKey, useSelection } from './usePurchaseOrders'

const id = z.number().int().positive().max(2147483647)
const pendingSchema = z.object({
  requestId: z.string().uuid(), supplierId: id, note: z.string().max(500).nullable(),
  lines: z.array(z.object({ productId: id, factor: id, unitId: id, qty: id })).min(1).max(100),
})

function restore(owner: number) {
  try {
    const json = sessionStorage.getItem(pendingKey(owner))
    return json ? pendingSchema.parse(JSON.parse(json)) : null
  } catch { return null }
}

export function useConfirmation(owner: number) {
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [pending, setPending] = useState(() => restore(owner))
  const [warning, setWarning] = useState(false)
  const [error, setError] = useState('')
  const locked = useRef(false)
  const saved = useRef(false)
  const lookup = useQuery({
    queryKey: ['order-lookup', owner, pending?.requestId], enabled: !!pending, retry: false,
    queryFn: ({ signal }) => lookupOrder(pending!.requestId, signal),
  })

  function finish(data: OrderDetail) {
    saved.current = true
    forget(owner)
    useSelection.setState({ items: [] })
    cache.setQueryData(['order', owner, data.id], data)
    void cache.invalidateQueries({ queryKey: ['orders', owner] })
    void navigate('/dat-hang/' + data.id, { replace: true })
  }
  const recovered = useEffectEvent(finish)
  useEffect(() => {
    if (lookup.data && !saved.current) recovered(lookup.data)
  }, [lookup.data])

  const mutation = useMutation({ mutationFn: confirmOrder, retry: false, networkMode: 'always' })
  function send(input: Omit<OrderRequest, 'requestId'>, allowUnsafe = false) {
    if (locked.current || saved.current) return
    const body = pending ?? { ...input, requestId: v7() }
    try { sessionStorage.setItem(pendingKey(owner), JSON.stringify(body)) }
    catch {
      if (!allowUnsafe) { setWarning(true); return }
    }
    locked.current = true
    setWarning(false)
    setError('')
    mutation.mutate(body, {
      onSuccess: finish,
      onError: err => {
        locked.current = false
        if (err instanceof ApiError && [400, 404, 409].includes(err.status)) {
          forget(owner)
          setPending(null)
          setError(err.message)
          void cache.invalidateQueries({ queryKey: ['order-product', owner] })
          void cache.invalidateQueries({ queryKey: ['order-suppliers', owner] })
        } else {
          setPending(body)
        }
      },
    })
  }
  const missing = lookup.error instanceof ApiError && lookup.error.status === 404
  return { pending, lookup, missing, saved, warning, error, send, busy: mutation.isPending,
    edit: () => { setError(''); setWarning(false) } }
}
