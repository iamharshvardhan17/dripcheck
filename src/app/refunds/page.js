import LegalPage, { List, Section, TextLink } from '@/components/LegalPage';
import { CLOTHES_LIMIT } from '@/lib/plans';

export const metadata = {
  title: 'Refund Policy',
  description: 'How refunds and cancelling work for Capsul Space paid plans.',
};

export default function RefundsPage() {
  return (
    <LegalPage
      title="Refund and Cancellation Policy"
      short={[
        'We do not give refunds for paid plans, unless the law says we must.',
        'You can cancel any time.',
        'After you cancel, you keep your plan until the time you paid for ends.',
      ]}
    >
      <Section title="Try it free first">
        <p>
          The Free plan holds up to {CLOTHES_LIMIT.free} clothes and needs no card. Please use it to check that Capsul Space is right for you before you pay.
        </p>
      </Section>

      <Section title="No refunds">
        <p>
          Payments for paid plans are not refunded. This is the same for monthly and yearly plans, for the first payment and for renewals, and if you stop using the app before your paid time ends.
        </p>
        <p>
          Some countries give buyers a right to a refund, for example in the first days after buying online. If the law where you live gives you that right, you still have it, and this policy does not take it away.
        </p>
      </Section>

      <Section title="How to cancel">
        <List
          items={[
            'Sign in and tap your initial at the top right.',
            'Tap “My plan”, pick the plan you have, tap “See my plan” and then “Manage or cancel”. If a payment didn’t go through, tap “Fix payment” instead.',
            'On the website this opens a page run by Dodo Payments, where you can cancel.',
            'Bought in the Android or iPhone app? Cancel in Google Play or the App Store: open the store on your phone, then Subscriptions.',
          ]}
        />
        <p>
          Cancelling stops the next payment. Plans renew on their own, so please cancel before the renewal date if you don’t want to pay again.
        </p>
      </Section>

      <Section title="After your plan ends">
        <p>
          Your account goes back to the Free plan. The clothes you saved stay in your account. If you have {CLOTHES_LIMIT.free} or more, you can’t add new ones until you remove some or pick a paid plan again.
        </p>
      </Section>

      <Section title="If a payment looks wrong">
        <p>
          If you were charged twice, or charged after you cancelled, tell us using the contact details below. Please write from the email on your account and include the payment date. We will look into it.
        </p>
        <p>
          Dodo Payments sells the plans for us and handles the payments. Its name may be on your receipt and card statement. Dodo Payments may also deal with refund requests under its own rules.
        </p>
        <p>
          See also our <TextLink href="/terms">Terms of Service</TextLink>.
        </p>
      </Section>
    </LegalPage>
  );
}
