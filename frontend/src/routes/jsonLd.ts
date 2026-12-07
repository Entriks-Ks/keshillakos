import { useEffect } from 'react'

const ATTR = 'data-kh-jsonld'

/**
 * Adds one JSON-LD block to <head> while the page is mounted (brief ch. 07.7).
 * The data must describe what the page visibly shows. Pass null to add nothing.
 */
export function useJsonLd(id: string, data: Record<string, unknown> | null) {
  const json = data ? JSON.stringify(data) : ''
  useEffect(() => {
    if (!json) return
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute(ATTR, id)
    script.text = json
    document.head.querySelectorAll(`script[${ATTR}="${id}"]`).forEach((node) => node.remove())
    document.head.appendChild(script)
    return () => script.remove()
  }, [id, json])
}

/** Absolute URL on the current origin. */
export function absoluteUrl(path: string) {
  return new URL(path, window.location.origin).href
}

export function breadcrumbList(items: Array<{ name: string; path?: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.path ? { item: absoluteUrl(item.path) } : {}),
    })),
  }
}

/** Most specific schema.org type for a provider's main category (brief appendix A.3). */
export function serviceTypeFor(categories: string[]) {
  const keys = categories.join(' ').toLowerCase()
  if (/notar|noter/.test(keys)) return 'Notary'
  if (/legal|ligj|law|recht/.test(keys)) return 'LegalService'
  if (/account|kontab|tax|tatim|steuer/.test(keys)) return 'AccountingService'
  if (/financ|insurance|sigurim/.test(keys)) return 'FinancialService'
  return 'ProfessionalService'
}
