import { headers } from 'next/headers';
import {
  AccessDeniedScreen,
  EditorDisabledScreen,
  SignInScreen,
} from '@/editor/components/AuthScreens';
import { logoProps } from '@/components/site/logo';
import { EditorShell } from '@/editor/components/EditorShell';
import { StringsProvider } from '@/editor/strings';
import { getEditorAccess, toIdentity } from '@/lib/auth/access';
import { readSiteConfig } from '@/lib/site-config';

// The editor reads and writes the working tree, so it is never prerendered.
export const dynamic = 'force-dynamic';

export default async function EditorPage() {
  const access = await getEditorAccess(await headers());

  // The editor has no `[lang]` segment -- it is a tool, not a published page
  // -- so every screen on it speaks the site's main language.
  const config = readSiteConfig();
  const locale = config.i18n.defaultLocale;
  // the site's own mark on the sign-in screens, so it is plain whose editor it is
  const brand = logoProps(config.site);

  switch (access.status) {
    case 'disabled':
      return (
        <StringsProvider locale={locale}>
          <EditorDisabledScreen brand={brand} reason={access.reason} />
        </StringsProvider>
      );

    case 'anonymous':
      return (
        <StringsProvider locale={locale}>
          <SignInScreen brand={brand} policy={access.policy} methods={access.methods} />
        </StringsProvider>
      );

    case 'forbidden':
      return (
        <StringsProvider locale={locale}>
          <AccessDeniedScreen
            brand={brand}
            name={access.user.name}
            image={access.user.image}
            reason={access.reason}
            policy={access.policy}
            roles={access.roles}
          />
        </StringsProvider>
      );

    case 'allowed':
      return <EditorShell identity={toIdentity(access)} locale={locale} />;
  }
}
