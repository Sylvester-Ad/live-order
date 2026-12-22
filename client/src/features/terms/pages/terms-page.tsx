import { Link } from "react-router-dom";

import { Brand } from "../../../components/layout/brand";

export function TermsPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Brand />
          <Link className="text-sm font-semibold text-brand-700 hover:text-brand-900" to="/">
            Back to LiveOrder
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <article className="rounded-panel border border-border bg-white p-5 shadow-panel sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">
            Using LiveOrder
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Terms of Service
          </h1>
          <p className="mt-3 text-sm text-ink-muted">Last updated: 22 December 2026</p>
          <p className="mt-6 leading-7 text-ink-muted">
            These terms describe the basic rules for using LiveOrder. They are
            a plain-language starting point and should receive appropriate
            legal review before being treated as a final legal document.
          </p>

          <div className="mt-8 grid gap-8">
            <section aria-labelledby="what-liveorder-provides">
              <h2 className="text-xl font-bold text-ink" id="what-liveorder-provides">
                What LiveOrder provides
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder provides tools for sellers to create public Stores,
                manage product listings, share Store links, and receive and
                manage customer orders. Customers can browse published Stores
                and place orders without creating a LiveOrder account.
                LiveOrder is a storefront and order-management platform; it
                does not sell the seller&apos;s products or act as the seller.
              </p>
            </section>

            <section aria-labelledby="seller-accounts">
              <h2 className="text-xl font-bold text-ink" id="seller-accounts">
                Seller accounts
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Sellers must provide accurate account information and keep
                their sign-in details secure. Sellers are responsible for
                activity carried out through their accounts. Do not share
                credentials with people who should not have access. Contact
                LiveOrder if you believe your account has been accessed
                without permission.
              </p>
            </section>

            <section aria-labelledby="seller-responsibilities">
              <h2 className="text-xl font-bold text-ink" id="seller-responsibilities">
                Seller responsibilities
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Sellers are responsible for their products and Store content,
                including accurate descriptions, prices, options, and stock
                information. Sellers manage customer communication, order
                fulfilment, delivery arrangements, payment checks, and any
                customer complaints, cancellations, refunds, and other
                remedies relating to their products and transactions, subject
                to applicable law. LiveOrder does not independently guarantee
                refunds or act as the seller in disputes between sellers and
                customers. Sellers must handle customer information obtained
                through their Stores appropriately and only for suitable
                purposes, such as managing the customer&apos;s order and
                communicating about it.
              </p>
            </section>

            <section aria-labelledby="customer-responsibilities">
              <h2 className="text-xl font-bold text-ink" id="customer-responsibilities">
                Customer responsibilities
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Customers should provide accurate contact and delivery
                information, and review their selected products, options, and
                order details before submitting an order. Contact the relevant
                seller about fulfilment, delivery, cancellations, or concerns
                about a specific order. Do not use LiveOrder fraudulently,
                abusively, or unlawfully.
              </p>
            </section>

            <section aria-labelledby="orders-and-payment">
              <h2 className="text-xl font-bold text-ink" id="orders-and-payment">
                Orders and payment
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Submitting an order does not guarantee that the seller will
                accept or fulfil it. Sellers review submitted orders, confirm
                product availability, communicate any acceptance, changes, or
                cancellations, and arrange fulfilment and delivery. Customers
                pay the seller directly using the payment instructions the
                seller provides. LiveOrder is not the seller, payment
                recipient, or payment processor for these transactions.
                Sellers are responsible for checking payments and updating
                order payment status; LiveOrder does not automatically verify
                a Mobile Money payment.
              </p>
            </section>

            <section aria-labelledby="acceptable-use">
              <h2 className="text-xl font-bold text-ink" id="acceptable-use">
                Acceptable use
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Use LiveOrder only in ways you are authorized to and in
                accordance with applicable laws. Do not use the service to
                deceive or harm others, infringe someone else&apos;s rights,
                misuse customer information, attempt unauthorized access, or
                interfere with the service or its security.
              </p>
            </section>

            <section aria-labelledby="account-access">
              <h2 className="text-xl font-bold text-ink" id="account-access">
                Account access and misuse
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder may restrict, suspend, or terminate access in
                response to serious misuse, suspected fraud, security risks,
                or significant breaches of these terms. Where reasonably
                possible, we will communicate the reason and allow an
                opportunity to address the issue. Immediate action may be
                necessary to protect users, the service, or its security.
                Contact us if you need help with access to your account.
              </p>
            </section>

            <section aria-labelledby="availability">
              <h2 className="text-xl font-bold text-ink" id="availability">
                Availability and changes
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder may change features or be temporarily unavailable,
                for example during maintenance, service interruptions, or
                problems with services it depends on. We cannot promise that
                the service will always be available or error-free. Sellers
                remain responsible for keeping their own order and fulfilment
                records as needed for their business.
              </p>
            </section>

            <section aria-labelledby="fees">
              <h2 className="text-xl font-bold text-ink" id="fees">
                Fees
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder may offer features with platform fees. If a fee
                applies, the amount and billing terms will be shown before you
                choose or use the paid feature. These terms do not promise that
                LiveOrder will always be free.
              </p>
            </section>

            <section aria-labelledby="terms-changes">
              <h2 className="text-xl font-bold text-ink" id="terms-changes">
                Changes to these terms
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder may update these terms as the service evolves. The
                latest version and its update date will be published on this
                page. Where a change materially affects users, LiveOrder will
                take reasonable steps to communicate it.
              </p>
            </section>

            <section aria-labelledby="contact">
              <h2 className="text-xl font-bold text-ink" id="contact">
                Contact and privacy
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Contact LiveOrder at{" "}
                <a className="font-semibold text-brand-700 hover:text-brand-900" href="mailto:support@liveorder.site">
                  support@liveorder.site
                </a>
                . For information about how LiveOrder handles information, see
                the <Link className="font-semibold text-brand-700 hover:text-brand-900" to="/privacy">Privacy Policy</Link>.
              </p>
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}
