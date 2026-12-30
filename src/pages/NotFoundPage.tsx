import { Compass } from 'lucide-react';
import { Button, Card, EmptyState } from '../components/ui';

export function NotFoundPage({ what }: { what?: string }) {
  return (
    <Card className="mx-auto mt-10 max-w-xl">
      <EmptyState
        as="h1"
        icon={<Compass size={20} />}
        title={what ? `We couldn’t find that ${what}` : 'This page doesn’t exist'}
        body={what ? 'It may have been deleted, or it is not shared with you any more.' : 'Check the address, or go back to your projects.'}
        action={
          <Button variant="primary" to="/projects">
            Go to my projects
          </Button>
        }
      />
    </Card>
  );
}
