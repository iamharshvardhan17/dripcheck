import LegalPage, { List, Section, TextLink } from '@/components/LegalPage';
import { BUSINESS } from '@/lib/business';

export const metadata = {
  title: 'Privacy Policy',
  description: 'What Capsul Space saves, where it is kept, and who it is shared with.',
};

const B = ({ children }) => <strong className="text-gray-900">{children}</strong>;

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      short={[
        'We save what the app needs: your account details, your clothes and what you wore.',
        'We don’t sell your data, show ads or follow you on other websites. We only count visits, without cookies.',
        'Taking the background away and “Try it on” happen on your own device. Your photos are not sent anywhere for it.',
      ]}
    >
      <Section title="Who we are">
        <p>
          Capsul Space is run by {BUSINESS.name} (“we”, “us”). This page explains what happens to your information when you use it.
        </p>
      </Section>

      <Section title="What we save in your account">
        <List
          items={[
            <><B>Account:</B> your name and email address. If you use Google to sign in, we get your name, email and profile picture from Google. If you use a password, it is stored in a scrambled form that we can’t read.</>,
            <><B>Clothes:</B> the photos you add, and the name, type, color, occasions, seasons, favorites and wear count of each piece. Photos are made smaller on your device before they are saved.</>,
            <><B>What you wore:</B> which clothes you marked as worn, and on which day.</>,
            <><B>Your plan:</B> if you have a paid plan, we save your email, which plan it is, its status, the date it is paid until, and your customer and subscription numbers. We never see or save your card number.</>,
          ]}
        />
        <p>We use this to run the app, show you your wardrobe, give you the right plan and answer you when you contact us.</p>
      </Section>

      <Section title="What stays on your device">
        <List
          items={[
            'Outfits you put together and save. They are kept only in the browser or app where you made them, not in your account.',
            'The cut-out pictures of your clothes, and which mannequin you picked. The cut-outs are deleted when you sign out.',
            'A copy of your clothes and wear history, so the app opens fast and works with a weak connection.',
            'Your sign-in, and which plan you have.',
          ]}
        />
        <p>
          Signing out removes the copy of your clothes and wear history from that browser or app, unless something is still waiting to be saved to your account. Saved outfits stay there. On a shared device, you can also clear this site’s data in the browser settings.
        </p>
        <p>
          If you look around without an account, your changes stay in that browser tab and go away when you close it.
        </p>
      </Section>

      <Section title="Cookies and tracking">
        <p>
          We don’t use advertising or tracking cookies. To see how many people visit, we use Vercel Web Analytics. It counts which pages are opened, the website you came from, your country, and your type of device and browser. It doesn’t use cookies, and we see totals, not who you are. The app uses your browser’s storage only for the things listed above and to remember small choices. Google and Dodo Payments may use their own cookies on their own pages.
        </p>
      </Section>

      <Section title="Who helps us run the app">
        <p>We don’t sell your information. These companies handle some of it so the app can work:</p>
        <List
          items={[
            <><B>Supabase</B> keeps the accounts and the database.</>,
            <><B>Vercel</B> hosts the website and counts visits. Like most hosts, it can record basic details such as your IP address and browser.</>,
            <><B>Google</B> signs you in, if you choose “Continue with Google”.</>,
            <><B>Dodo Payments</B> sells our paid plans. We give it your name, email and account number when you go to pay. It collects your card and billing details itself and keeps its own payment records.</>,
            <><B>Google Play or the App Store</B> sells plans in our phone app, and <B>RevenueCat</B> tells us which plan was bought. It gets your account number and the purchase, not your name, email or card.</>,
          ]}
        />
        <p>
          These companies may keep or handle information in other countries. We may also share information if the law requires it.
        </p>
      </Section>

      <Section title="AI features">
        <p>
          The AI features are marked “Coming soon” and were switched off when we wrote this page, so nothing is sent for them. If they are on and you have a plan that includes them, this is sent to <B>Anthropic</B>, the company behind the AI:
        </p>
        <List
          items={[
            'When you add a photo: that photo, to fill in the name, type, color, occasions and seasons.',
            'When you ask the AI stylist for outfits: the details of your clothes (not the photos), how often and how recently you wore them, the occasion and season, and any note you type.',
          ]}
        />
      </Section>

      <Section id="delete" title="How long we keep it, and deleting it">
        <p>
          We keep your information while you have an account. You can change or delete any piece of clothing in the app, and take a day’s wear out of “What I Wore”. If you delete a piece, its photo and details are removed from your account. The dates you wore it can stay in your history without them.
        </p>
        <p>
          To delete your whole account, tap your initial at the top right to open “Account”, and then “Delete my account”. This removes your account, clothes, photos, wear history and plan record from our database, and cancels a plan paid on our website so you are not charged again. A plan bought in the phone app is cancelled in Google Play or the App Store. If you can’t sign in, contact us from the email you signed up with.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can download a copy of your clothes and wear history on the “Account” page. You can also ask us for a copy of your information, or ask us to correct or delete it. The law where you live may give you more rights, including the right to complain to your data protection authority.
        </p>
      </Section>

      <Section title="Keeping it safe">
        <p>
          The site uses a secure (HTTPS) connection, and the database is set so each signed-in user can only open their own wardrobe. The people who run Capsul Space can open the database when they need to, for example to fix a problem or help you. No service can promise perfect safety, so please use a strong password that you don’t use anywhere else.
        </p>
      </Section>

      <Section title="Children">
        <p>
          If you are under 18, use Capsul Space only with the permission of a parent or guardian. If you think a child has signed up without it, contact us and we will delete the account.
        </p>
      </Section>

      <Section title="Changes to this page">
        <p>
          When we change how we use your information, we will update this page and the date at the top. See also our <TextLink href="/terms">Terms of Service</TextLink>.
        </p>
      </Section>
    </LegalPage>
  );
}
