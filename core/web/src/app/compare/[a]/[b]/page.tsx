import { Suspense } from 'react'
import { CompareLoading } from '../../compare-loading'
import { ComparePageInner } from '../../compare-page-inner'

export default function CompareTwoPage() {
  return (
    <Suspense fallback={<CompareLoading />}>
      <ComparePageInner />
    </Suspense>
  )
}
