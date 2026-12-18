import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import 'core/auth/auth_store.dart';
import 'core/legal/agreement_store.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_store.dart';
import 'core/user/user_store.dart';
import 'core/widgets/keyboard_dismiss.dart';
import 'features/auth/login_screen.dart';
import 'features/home/main_shell.dart';
import 'features/legal/agreement_consent_screen.dart';

class MultiAiApp extends StatelessWidget {
  const MultiAiApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => ThemeStore()..initialize()),
        ChangeNotifierProvider(create: (_) => AgreementStore()..initialize()),
        ChangeNotifierProvider(create: (_) => AuthStore()..initialize()),
        ChangeNotifierProxyProvider<AuthStore, UserStore>(
          create: (_) => UserStore(),
          update: (_, auth, store) => (store ?? UserStore())..bindAuth(auth),
        ),
      ],
      child: Consumer3<AuthStore, ThemeStore, AgreementStore>(
        builder: (context, auth, theme, agreement, _) {
          if (!auth.initialized ||
              !theme.initialized ||
              !agreement.initialized) {
            return MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.build(
                brightness: Brightness.light,
                palette: appPalettes.first,
                radiusStyle: AppRadiusStyle.soft,
              ),
              darkTheme: AppTheme.build(
                brightness: Brightness.dark,
                palette: appPalettes.first,
                radiusStyle: AppRadiusStyle.soft,
              ),
              themeMode: theme.mode,
              builder: (context, child) => KeyboardDismissRegion(
                child: child ?? const SizedBox.shrink(),
              ),
              home: const _SplashScreen(),
            );
          }
          return MaterialApp(
            debugShowCheckedModeBanner: false,
            title: '鱼梦工具',
            locale: const Locale('zh', 'CN'),
            supportedLocales: const [Locale('zh', 'CN'), Locale('en', 'US')],
            localizationsDelegates: const [
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            themeMode: theme.mode,
            theme: AppTheme.build(
              brightness: Brightness.light,
              palette: theme.palette,
              radiusStyle: theme.radiusStyle,
            ),
            darkTheme: AppTheme.build(
              brightness: Brightness.dark,
              palette: theme.palette,
              radiusStyle: theme.radiusStyle,
            ),
            themeAnimationDuration: const Duration(milliseconds: 460),
            themeAnimationCurve: Curves.easeOutCubic,
            builder: (context, child) =>
                KeyboardDismissRegion(child: child ?? const SizedBox.shrink()),
            home: !agreement.accepted
                ? const AgreementConsentScreen()
                : auth.loggedIn
                ? const MainShell()
                : const LoginScreen(),
          );
        },
      ),
    );
  }
}

class _SplashScreen extends StatefulWidget {
  const _SplashScreen();

  @override
  State<_SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<_SplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1300),
  )..repeat(reverse: true);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      body: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Theme.of(context).scaffoldBackgroundColor,
              scheme.primary.withValues(alpha: 0.12),
            ],
          ),
        ),
        child: Center(
          child: AnimatedBuilder(
            animation: _controller,
            builder: (context, child) {
              final scale = 0.96 + _controller.value * 0.05;
              return Transform.scale(scale: scale, child: child);
            },
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 74,
                  height: 74,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [scheme.primary, scheme.tertiary],
                    ),
                    borderRadius: BorderRadius.circular(24),
                    boxShadow: [
                      BoxShadow(
                        color: scheme.primary.withValues(alpha: 0.28),
                        blurRadius: 28,
                        offset: const Offset(0, 12),
                      ),
                    ],
                  ),
                  child: const Icon(
                    Icons.auto_awesome_rounded,
                    color: Colors.white,
                    size: 36,
                  ),
                ),
                const SizedBox(height: 18),
                const Text(
                  '鱼梦工具',
                  style: TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.4,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '正在准备你的创作空间…',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
