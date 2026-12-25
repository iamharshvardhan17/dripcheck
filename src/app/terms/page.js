import LegalPage, { List, Section, TextLink } from '@/components/LegalPage';
import { BUSINESS } from '@/lib/business';
import { CLOTHES_LIMIT, PLANS, billingNote, clothesLimit, money } from '@/lib/plans';

export const metadata = {
  title: 'Terms of Service',
  description: 'The rules for using Capsul Space, its plans and payments.',
};

const holds = (id) => (Number.isFinite(clothesLimit(id)) ? `up to ${clothesLimit(id)} clothes` : 'unlimited clothes');

function planLine(plan) {
  const yearly = plan.yearly < plan.monthly ? `, or ${money(plan.yearly)} a month on yearly billing (${billingNote(plan, 'yearly')})` : '';
  const size = plan.people > 1 ? `for up to ${plan.people} people, ${holds(plan.id)} each` : holds(plan.id);
  return (
    <>
      <strong className="text-gray-900">{plan.name}</strong>: {money(plan.monthly)} a month{yearly}, {size}.
      {plan.notYet && ' Not on sale yet.'}
    </>
  );
}

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      short={[
        'Your clothes and photos stay yours.',
        `Free holds up to ${CLOTHES_LIMIT.free} clothes. Paid plans renew on their own until you cancel.`,
        'Outfits are ideas to help you, not promises about how something will look or fit.',
      ]}
    >
      <Section title="About these terms">
        <p>
          Capsul Space is a website run by {BUSINESS.name} (“we”, “us”). It helps you save your clothes, make outfits and remember what you wore. By using it, you agree to these terms. If you don’t agree, please don’t use it.
        </p>
      </Section>

      <Section title="Your account">
        <List
          items={[
            'You can look around with sample clothes without an account. To add your own, you need one.',
            'Use your own, permanent email address. Temporary email addresses are not allowed.',
            'Keep your password safe. Tell us if you think someone else is using your account.',
            'If you are under 18, use Capsul Space only with the permission of a parent or guardian.',
          ]}
        />
      </Section>

      <Section title="Your clothes and photos">
        <p>
          What you add stays yours. You let us store it and show it back to you, only so the app can work. Other users can’t see your wardrobe.
        </p>
        <p>
          Only add photos you have the right to use. Don’t add anything illegal, or photos of other people without their permission.
        </p>
      </Section>

      <Section title="Outfits and “Try it on”">
        <p>
          Outfit suggestions are ideas. “Try it on” is a styling preview on a mannequin, not an exact size or fit. Please use your own judgement before you buy, wear or give away anything.
        </p>
        <p>
          Anything marked “Coming soon”, such as the AI stylist, is not part of any plan yet. Please don’t pay for a plan only because of it. When AI features are added, they can make mistakes.
        </p>
      </Section>

      <Section title="Plans and prices">
        <List
          items={[
            <><strong className="text-gray-900">Free</strong>: $0, {holds('free')}.</>,
            ...PLANS.map(planLine),
          ]}
        />
        <p>
          Finding outfits for you is part of Pro and Family. You can see everything in each plan on the <TextLink href="/#pricing">pricing section</TextLink>. Tax may be added for your country. You see the full price before you pay.
        </p>
      </Section>

      <Section title="Paying and renewing">
        <p>
          Dodo Payments sells the plans for us. You pay on its secure page, and its name may be on your receipt and card statement. Its own terms may also apply to the payment.
        </p>
        <p>
          Paid plans renew on their own every month or every year until you cancel. If a renewal payment doesn’t go through, your paid plan can stop. If we change a price, we will tell you before you pay the new one.
        </p>
      </Section>

      <Section title="Cancelling and refunds">
        <p>
          You can cancel any time from “My plan” in the menu. You keep your plan until the time you paid for ends, then your account goes back to Free. The clothes you saved stay.
        </p>
        <p>
          We do not give refunds, unless the law says we must. Read the <TextLink href="/refunds">Refund and Cancellation Policy</TextLink> for details.
        </p>
      </Section>

      <Section title="Fair use">
        <p>Please don’t:</p>
        <List
          items={[
            'try to get into someone else’s account or data',
            'try to break, overload or copy the service, or get around plan limits',
            'use Capsul Space for anything illegal.',
          ]}
        />
        <p>We may limit or close an account that does this.</p>
      </Section>

      <Section title="Closing your account">
        <p>
          You can stop using Capsul Space any time. To delete your account, tap your initial at the top right to open “Account”, and then “Delete my account”. This also cancels a plan paid on our website, so you are not charged again. A plan bought in the phone app is cancelled in Google Play or the App Store.
        </p>
      </Section>

      <Section title="If something goes wrong">
        <p>
          We work to keep Capsul Space running, but it can have mistakes or be unavailable at times. Keep your own copy of any photo that matters to you.
        </p>
        <p>
          As far as the law allows, we are not responsible for losses that come from using Capsul Space. Nothing in these terms takes away rights that the law gives you.
        </p>
      </Section>

      <Section title="Changes to these terms">
        <p>
          We may update these terms. The date at the top shows the latest version. If you keep using Capsul Space after a change, the new terms apply.
        </p>
      </Section>

      {BUSINESS.country && (
        <Section title="Law">
          <p>
            The law of {BUSINESS.country} applies to these terms. If the law where you live protects you as a buyer, you keep that protection.
          </p>
        </Section>
      )}
    </LegalPage>
  );
}
