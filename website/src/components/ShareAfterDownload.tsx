import { useId, useState, type FormEvent } from 'react';
import { MAX_ANSWER_LENGTH, SHARE_QUESTIONS, buildSharePost, shareIntentUrl } from '../data/launch';
import { PostPreview } from './PostPreview';
import { trackXShare } from '../utils/analytics';

const QUESTION = SHARE_QUESTIONS[0];

/** For people who got in without posting, once their download starts. */
export function ShareAfterDownload() {
  const id = useId();
  const [answer, setAnswer] = useState('');
  const post = buildSharePost(QUESTION, answer);

  const openX = (e: FormEvent) => {
    e.preventDefault();
    if (!post) return;
    window.open(shareIntentUrl(post), '_blank', 'noopener,noreferrer');
    trackXShare('after-download');
  };

  return (
    <form className="ea-share-after" onSubmit={openX}>
      <label htmlFor={id}>
        <strong>Your download has started.</strong> {QUESTION.question}
      </label>
      <div className="ea-input-row">
        <input
          id={id}
          type="text"
          className="ea-input"
          placeholder="Your answer"
          autoComplete="off"
          maxLength={MAX_ANSWER_LENGTH}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
        />
        <button type="submit" className="btn-dark" disabled={!post}>
          Post on X
        </button>
      </div>
      <PostPreview question={QUESTION} post={post} />
    </form>
  );
}
