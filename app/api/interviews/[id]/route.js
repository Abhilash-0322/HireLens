import { deleteInterview, saveInterview } from '../../../../server/handlers.js';
import { resultResponse, withUser } from '../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';

export async function PUT(request, { params }) {
  return withUser(request, async user => {
    const body = await request.json();
    return resultResponse(await saveInterview(user, params.id, { ...body, interviewId: body.interviewId ?? params.id }));
  });
}

export async function DELETE(request, { params }) {
  return withUser(request, async user => resultResponse(await deleteInterview(user, params.id)));
}