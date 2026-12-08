import { NextResponse } from 'next/server';

const GATEWAY_URL = 'http://192.168.100.13:4875';

export async function GET(request: Request) {
  try {
    const cookieHeader = request.headers.get('cookie') || '';

    const token = cookieHeader.match(/(?:^|;\s*)eithermall_admin_session=([^;]+)/)?.[1];

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          message: 'Administrator login is required.',
        },
        { status: 401 }
      );
    }

    const response = await fetch(`${GATEWAY_URL}/gateway/terminals/all`, {
      headers: {
        Cookie: `eithermall_admin_session=${token}`,
      },
      cache: 'no-store',
    });

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch (error) {
    console.error('[Backoffice Gateway] Terminal loading error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Could not retrieve terminal requests.',
      },
      { status: 503 }
    );
  }
}
