import { Link } from '../../app/router';
import { SocialFanout } from '../../components/SocialFanout';
import { StepFrame, stepHref } from './StepFrame';

export function PlacesStep() {
  return (
    <StepFrame
      id="places"
      title="Chats, meetings and social."
      lede={<p>Kind things turn up in more places than your inbox. Add any of these now, or whenever you like.</p>}
      next={{ label: 'Next: your AI assistant', to: stepHref('assistant') }}
    >
      <div className="source-cards">
        <article className="source-card">
          <h2 className="source-card__title">Chats and transcripts</h2>
          <p>
            Bring in a WhatsApp chat, your Instagram, Messenger or LinkedIn messages, a meeting transcript, or the
            transcript of a voice memo. Witness reads it in your browser, and you choose what to keep.
          </p>
          <div className="button-row">
            <Link to="/app/bring-in" className="btn btn--primary">
              Bring one in
            </Link>
          </div>
        </article>
        <article className="source-card">
          <h2 className="source-card__title">Social media</h2>
          <p>
            Social Fanout gathers comments and messages from your Facebook Page, Instagram and TikTok. Connect it once,
            and the kind ones wait in Maybe.
          </p>
          <SocialFanout />
        </article>
      </div>
    </StepFrame>
  );
}
