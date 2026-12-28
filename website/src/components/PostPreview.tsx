import type { ShareQuestion } from '../data/launch';

/** Shows the ending before there is an answer, so people see what they are filling in and nothing jumps when they type. */
export function PostPreview({ question, post }: { question: ShareQuestion; post: string }) {
  return (
    <p className="ea-post-preview" data-empty={!post}>
      {post || `Your answer. ${question.ending}`}
      <small>You can change it on X before you post.</small>
    </p>
  );
}
