import { Link } from "react-router-dom";

import { Brand } from "../../../components/layout/brand";

export function PrivacyPage() {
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
            Your information
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm text-ink-muted">Last updated: 22 December 2026</p>
          <p className="mt-6 leading-7 text-ink-muted">
            This policy explains how LiveOrder handles information when sellers
            manage Stores and customers browse them or place orders. It describes
            the service as currently built; it is not legal advice or a statement
            of regulatory certification.
          </p>

          <div className="mt-8 grid gap-8">
            <section aria-labelledby="information-collected">
              <h2 className="text-xl font-bold text-ink" id="information-collected">
                Information we collect
              </h2>
              <ul className="mt-3 grid list-disc gap-2 pl-5 leading-7 text-ink-muted">
                <li>
                  Seller account information, including name, email address,
                  sign-in credentials, and information used to verify or recover
                  an account.
                </li>
                <li>
                  Store and product information, such as Store name and link,
                  Store settings, product names, prices, options, stock, and
                  product images. Sellers may also provide Mobile Money
                  instructions, including a provider, account name, and phone
                  number.
                </li>
                <li>
                  Customer information submitted at checkout: name, phone
                  number, delivery location, selected products and options, and
                  order details. Contact and delivery information is made
                  available to the relevant Store seller to fulfil the order
                  and communicate with the customer. The order also records its
                  total and payment status, and may keep a snapshot of the
                  seller&apos;s Mobile Money instructions.
                </li>
                <li>
                  Technical information handled when the application is used,
                  such as network and request information needed to deliver,
                  secure, and troubleshoot the service.
                </li>
                <li>
                  When analytics is enabled, event information about Store and
                  product views, cart and checkout activity, orders, and seller
                  actions, along with identifiers such as seller, Store,
                  product, and order IDs and a pseudonymous browser identifier
                  for public visitors.
                </li>
              </ul>
            </section>

            <section aria-labelledby="how-information-is-used">
              <h2 className="text-xl font-bold text-ink" id="how-information-is-used">
                How we use information
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder uses information to create and manage seller
                accounts, operate Stores, display products, process and manage
                customer orders, send account verification and password-recovery
                emails, protect the application, and maintain its reliability.
                Analytics helps us understand how sellers and customers use
                LiveOrder and where the product can improve.
              </p>
            </section>

            <section aria-labelledby="orders-and-payments">
              <h2 className="text-xl font-bold text-ink" id="orders-and-payments">
                Orders and payment information
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Checkout information and order details are shared with the
                seller of the Store where the order is placed so they can
                fulfil and manage it. LiveOrder records payment status and may
                show the seller&apos;s Mobile Money instructions. Customers pay
                the seller directly; LiveOrder does not take or process the
                Mobile Money payment. Sellers operate independently of
                LiveOrder and are responsible for how they use customer
                information obtained through their Stores, including using it
                appropriately to fulfil orders and communicate with customers.
              </p>
            </section>

            <section aria-labelledby="service-providers">
              <h2 className="text-xl font-bold text-ink" id="service-providers">
                Service providers
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder uses service providers to operate the application:
                AWS hosts application services and supports database backups
                and operational logging; Cloudinary stores and delivers product
                images; Resend delivers seller account emails; and PostHog
                receives product-usage analytics when analytics is enabled.
                These providers process information as needed to provide their
                services. Information is not kept solely within LiveOrder.
              </p>
            </section>

            <section aria-labelledby="analytics">
              <h2 className="text-xl font-bold text-ink" id="analytics">
                Analytics
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Analytics events describe actions such as viewing a Store or
                product, adding an item to a cart, starting checkout, placing
                or viewing an order, and creating or updating Store products.
                Events may use seller and business-record IDs. Public visitors
                may be represented by a browser-level pseudonymous identifier;
                it is not a name, but it does not make the analytics data
                completely anonymous. Customer contact and delivery
                information is operational order data used by the application
                and made available to the relevant seller for fulfilment and
                communication; it is not intentionally included in LiveOrder
                product analytics event properties. The application limits
                event properties and does not send payment details or free-text
                form values as event properties. Ordinary network information
                may still be visible to the analytics service when a request
                is made.
              </p>
            </section>

            <section aria-labelledby="security">
              <h2 className="text-xl font-bold text-ink" id="security">
                Security
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                Seller passwords and access codes are stored as scrypt-derived
                hashes with random salts. Session tokens are random, stored as
                hashes in the database, and issued in HTTP-only cookies that
                are configured as Secure in production; protected seller
                routes check that the session is valid. Authentication
                endpoints have rate limits. The infrastructure configuration
                specifies encrypted EBS volumes and a backup bucket that blocks
                public access, requires SSL, and uses S3-managed encryption.
                These describe application and infrastructure configuration;
                deployed production settings have not been independently
                verified here. No internet-based service can guarantee
                absolute security.
              </p>
            </section>

            <section aria-labelledby="retention">
              <h2 className="text-xl font-bold text-ink" id="retention">
                Data retention
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder has not set a general retention period for seller
                accounts, Stores, products, orders, or product images. These
                records may remain in active systems, and this policy does not
                promise that they are deleted after a particular time.
                The repository&apos;s production infrastructure configuration
                specifies one-month (30-day) retention for container logs and
                90-day lifecycle expiry for database backup objects, including
                noncurrent versions. These are configuration settings and have
                not been independently verified against current production
                AWS resources. A backup may continue to contain a record until
                it expires. Login sessions are valid for seven days; email
                verification links expire after 24 hours and password-reset
                links after one hour. Those validity periods do not establish
                when the related database records are deleted. The service
                owners still need to decide and publish retention periods for
                business records.
              </p>
            </section>

            <section aria-labelledby="international-processing">
              <h2 className="text-xl font-bold text-ink" id="international-processing">
                Processing outside Ghana
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                LiveOrder&apos;s AWS infrastructure runs in the region selected
                for deployment. AWS and other providers may process information
                outside Ghana, depending on the region and service
                configuration. We do not make a blanket claim about where every
                provider stores data or what transfer safeguards apply.
              </p>
            </section>

            <section aria-labelledby="privacy-requests">
              <h2 className="text-xl font-bold text-ink" id="privacy-requests">
                Privacy requests
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                You may contact LiveOrder at{" "}
                <a className="font-semibold text-brand-700 hover:text-brand-900" href="mailto:support@liveorder.site">
                  support@liveorder.site
                </a>{" "}
                to ask about personal information we hold about you or to
                request access, correction or deletion, subject to applicable
                legal requirements. We may need to verify your identity before
                responding. For questions about a specific order, you may also
                contact the seller using the details they provided.
              </p>
            </section>

            <section aria-labelledby="policy-updates">
              <h2 className="text-xl font-bold text-ink" id="policy-updates">
                Policy updates
              </h2>
              <p className="mt-3 leading-7 text-ink-muted">
                We may update this policy as LiveOrder changes. The latest
                version and its update date will be published on this page.
              </p>
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}
