/**
 * Authentication & Session Management Module
 */

const Auth = {
  getToken: () => localStorage.getItem('copilot_token'),

  getUser: () => {
    try {
      return JSON.parse(localStorage.getItem('copilot_user'));
    } catch {
      return null;
    }
  },

  setUserSession: (token, user) => {
    localStorage.setItem('copilot_token', token);
    localStorage.setItem('copilot_user', JSON.stringify(user));
  },

  clearSession: () => {
    localStorage.removeItem('copilot_token');
    localStorage.removeItem('copilot_user');
  },

  logout: async () => {
    try {
      await API.post('/auth/logout', {});
    } catch (e) {
      // ignore
    }

    Auth.clearSession();
    window.location.href = '/pages/login.html';
  },

  // Role Guard for Protected Dashboard Pages
  guard: (allowedRoles = []) => {
    const token = Auth.getToken();
    const user = Auth.getUser();

    if (!token || !user) {
      window.location.href =
        `/pages/login.html?redirect=${encodeURIComponent(window.location.pathname)}`;
      return false;
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      showToast(
        `Unauthorized. Redirecting to your dashboard...`,
        'warning'
      );

      setTimeout(() => {
        Auth.redirectToRoleDashboard(user.role);
      }, 1000);

      return false;
    }

    // Populate user profile info in navbar/topbar if elements exist
    const userNameEls = document.querySelectorAll('.auth-user-name');
    userNameEls.forEach(
      (el) => (el.textContent = user.name || 'User')
    );

    const userEmailEls = document.querySelectorAll('.auth-user-email');
    userEmailEls.forEach(
      (el) => (el.textContent = user.email || '')
    );

    const userRoleEls = document.querySelectorAll('.auth-user-role');
    userRoleEls.forEach(
      (el) => (el.textContent = (user.role || '').toUpperCase())
    );

    const avatarEls = document.querySelectorAll('.auth-user-avatar');

    avatarEls.forEach((el) => {
      const initial = (user.name || 'U')
        .charAt(0)
        .toUpperCase();

      el.textContent = initial;
    });

    return true;
  },

  redirectToRoleDashboard: (role) => {
    switch (role) {
      case 'candidate':
        window.location.href =
          '/pages/candidate-dashboard.html';
        break;

      case 'recruiter':
        window.location.href =
          '/pages/recruiter-dashboard.html';
        break;

      case 'hr':
        window.location.href =
          '/pages/hr-dashboard.html';
        break;

      case 'admin':
        window.location.href =
          '/pages/admin-dashboard.html';
        break;

      default:
        window.location.href = '/index.html';
    }
  },
};


// ============================================================
// GLOBAL DOM HANDLERS FOR AUTH PAGES
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

  // ==========================================================
  // 1. PASSWORD SHOW / HIDE TOGGLE
  // ==========================================================

  document.querySelectorAll('.password-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {

      const targetId = btn.getAttribute('data-target');
      const input = document.getElementById(targetId);

      if (!input) return;

      if (input.type === 'password') {
        input.type = 'text';

        btn.innerHTML =
          '<i class="fa-solid fa-eye-slash"></i>';

      } else {
        input.type = 'password';

        btn.innerHTML =
          '<i class="fa-solid fa-eye"></i>';
      }
    });
  });


  // ==========================================================
  // 2. REGISTRATION FORM HANDLER
  // ==========================================================

  const registerForm =
    document.getElementById('register-form');

  if (registerForm) {

    registerForm.addEventListener('submit', async (e) => {

      e.preventDefault();

      const submitBtn =
        registerForm.querySelector(
          'button[type="submit"]'
        );

      const originalText =
        submitBtn.innerHTML;

      const name =
        document.getElementById('name').value.trim();

      const email =
        document.getElementById('email').value.trim();

      const password =
        document.getElementById('password').value;

      const confirmPassword =
        document.getElementById('confirmPassword').value;

      const role =
        document.querySelector(
          'input[name="role"]:checked'
        )?.value || 'candidate';


      if (password !== confirmPassword) {
        showToast(
          'Passwords do not match!',
          'error'
        );

        return;
      }


      try {

        submitBtn.disabled = true;

        submitBtn.innerHTML =
          '<i class="fa-solid fa-spinner fa-spin me-2"></i> Registering Account...';


        const res = await API.post(
          '/auth/register',
          {
            name,
            email,
            password,
            confirmPassword,
            role,
          }
        );


        // ====================================================
        // STORE EMAIL FOR OTP VERIFICATION
        // ====================================================

        sessionStorage.setItem(
          'copilot_verify_email',
          email
        );


        // ====================================================
        // DEMO OTP MODE
        //
        // Backend returns:
        // demoMode: true
        // demoOTP: "123456"
        // ====================================================

        if (
          res.demoMode === true &&
          res.demoOTP
        ) {

          sessionStorage.setItem(
            'copilot_demo_otp',
            res.demoOTP
          );

        } else {

          // Real email mode
          sessionStorage.removeItem(
            'copilot_demo_otp'
          );
        }


        showToast(
          res.message ||
            'OTP verification code generated!',
          'success'
        );


        // ====================================================
        // GO TO OTP PAGE
        // ====================================================

        setTimeout(() => {

          window.location.href =
            `/pages/verify-otp.html?email=${encodeURIComponent(email)}`;

        }, 1200);


      } catch (err) {

        showToast(
          err.message,
          'error'
        );

      } finally {

        submitBtn.disabled = false;

        submitBtn.innerHTML =
          originalText;
      }
    });
  }


  // ==========================================================
  // 3. OTP VERIFICATION FORM
  //    + AUTO-JUMP INPUTS
  //    + DEMO OTP DISPLAY
  // ==========================================================

  const otpForm =
    document.getElementById('otp-form');

  const otpInputs =
    document.querySelectorAll('.otp-digit');


  if (otpInputs.length > 0) {

    // ========================================================
    // OTP INPUT BEHAVIOR
    // ========================================================

    otpInputs.forEach((input, index) => {

      input.addEventListener('input', (e) => {

        // Allow only numbers
        e.target.value =
          e.target.value.replace(/[^0-9]/g, '');

        const val =
          e.target.value;

        // Auto move to next box
        if (
          val.length === 1 &&
          index < otpInputs.length - 1
        ) {

          otpInputs[index + 1].focus();
        }
      });


      // ======================================================
      // BACKSPACE → PREVIOUS BOX
      // ======================================================

      input.addEventListener('keydown', (e) => {

        if (
          e.key === 'Backspace' &&
          !e.target.value &&
          index > 0
        ) {

          otpInputs[index - 1].focus();
        }
      });


      // ======================================================
      // PASTE 6 DIGIT OTP
      // ======================================================

      input.addEventListener('paste', (e) => {

        e.preventDefault();

        const pasted =
          e.clipboardData
            .getData('text')
            .trim()
            .replace(/[^0-9]/g, '');


        if (pasted.length >= 6) {

          for (
            let i = 0;
            i < 6;
            i++
          ) {

            if (otpInputs[i]) {
              otpInputs[i].value =
                pasted[i];
            }
          }

          otpInputs[5].focus();
        }
      });
    });


    // ========================================================
    // GET EMAIL
    // ========================================================

    const urlParams =
      new URLSearchParams(
        window.location.search
      );

    const emailParam =
      urlParams.get('email') ||
      sessionStorage.getItem(
        'copilot_verify_email'
      );


    const targetEmailEl =
      document.getElementById(
        'target-email-display'
      );


    if (
      targetEmailEl &&
      emailParam
    ) {

      targetEmailEl.textContent =
        emailParam;
    }


    // ========================================================
    // DEMO OTP DISPLAY
    // ========================================================

    const demoOtpBox =
      document.getElementById(
        'demo-otp-box'
      );

    const demoOtpDisplay =
      document.getElementById(
        'demo-otp-display'
      );


    const demoOtp =
      sessionStorage.getItem(
        'copilot_demo_otp'
      );


    if (
      demoOtp &&
      demoOtpBox &&
      demoOtpDisplay
    ) {

      demoOtpBox.style.display =
        'block';

      demoOtpDisplay.textContent =
        demoOtp;
    }


    // ========================================================
    // OTP RESEND COOLDOWN TIMER
    // ========================================================

    let cooldownSeconds = 60;

    const resendBtn =
      document.getElementById(
        'btn-resend-otp'
      );

    const timerDisplay =
      document.getElementById(
        'resend-timer-count'
      );


    const startCooldownTimer = () => {

      cooldownSeconds = 60;


      if (resendBtn) {
        resendBtn.classList.add(
          'disabled'
        );
      }


      if (timerDisplay) {
        timerDisplay.textContent =
          `${cooldownSeconds}s`;
      }


      const interval =
        setInterval(() => {

          cooldownSeconds--;


          if (timerDisplay) {

            timerDisplay.textContent =
              cooldownSeconds > 0
                ? `${cooldownSeconds}s`
                : '';
          }


          if (
            cooldownSeconds <= 0
          ) {

            clearInterval(interval);


            if (resendBtn) {

              resendBtn.classList.remove(
                'disabled'
              );
            }
          }

        }, 1000);
    };


    startCooldownTimer();


    // ========================================================
    // RESEND OTP
    // ========================================================

    if (resendBtn) {

      resendBtn.addEventListener(
        'click',
        async (e) => {

          e.preventDefault();


          if (
            cooldownSeconds > 0
          ) {
            return;
          }


          try {

            resendBtn.innerHTML =
              '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';


            const res =
              await API.post(
                '/auth/resend-otp',
                {
                  email: emailParam,
                }
              );


            // ================================================
            // UPDATE DEMO OTP
            // ================================================

            if (
              res.demoMode === true &&
              res.demoOTP
            ) {

              sessionStorage.setItem(
                'copilot_demo_otp',
                res.demoOTP
              );


              if (
                demoOtpBox &&
                demoOtpDisplay
              ) {

                demoOtpBox.style.display =
                  'block';

                demoOtpDisplay.textContent =
                  res.demoOTP;
              }
            }


            // Clear existing OTP boxes
            otpInputs.forEach(
              (input) => {
                input.value = '';
              }
            );


            if (otpInputs[0]) {
              otpInputs[0].focus();
            }


            showToast(
              res.message ||
                'New 6-digit OTP code generated!',
              'success'
            );


            startCooldownTimer();


          } catch (err) {

            showToast(
              err.message,
              'error'
            );

          } finally {

            resendBtn.innerHTML =
              'Resend Code';
          }
        }
      );
    }


    // ========================================================
    // SUBMIT OTP
    // ========================================================

    if (otpForm) {

      otpForm.addEventListener(
        'submit',
        async (e) => {

          e.preventDefault();


          let fullOtp = '';


          otpInputs.forEach((input) => {

            fullOtp +=
              input.value.trim();
          });


          // ==================================================
          // VALIDATE 6 DIGITS
          // ==================================================

          if (
            fullOtp.length !== 6 ||
            !/^\d{6}$/.test(fullOtp)
          ) {

            showToast(
              'Please enter all 6 digits of the OTP verification code.',
              'warning'
            );

            return;
          }


          const submitBtn =
            otpForm.querySelector(
              'button[type="submit"]'
            );

          const originalText =
            submitBtn.innerHTML;


          try {

            submitBtn.disabled = true;

            submitBtn.innerHTML =
              '<i class="fa-solid fa-spinner fa-spin me-2"></i> Verifying Code...';


            // =================================================
            // IMPORTANT:
            // Frontend does NOT verify OTP itself.
            //
            // Server checks:
            // 1. Correct OTP
            // 2. Expiry
            // 3. User account
            // =================================================

            const res =
              await API.post(
                '/auth/verify-otp',
                {
                  email: emailParam,
                  otp: fullOtp,
                }
              );


            // =================================================
            // SUCCESS
            // =================================================

            showToast(
              'Email verified successfully! Welcome aboard.',
              'success'
            );


            Auth.setUserSession(
              res.token,
              res.user
            );


            // Demo OTP is no longer needed
            sessionStorage.removeItem(
              'copilot_demo_otp'
            );

            sessionStorage.removeItem(
              'copilot_verify_email'
            );


            setTimeout(() => {

              Auth.redirectToRoleDashboard(
                res.user.role
              );

            }, 1200);


          } catch (err) {

            showToast(
              err.message,
              'error'
            );

          } finally {

            submitBtn.disabled = false;

            submitBtn.innerHTML =
              originalText;
          }
        }
      );
    }
  }


  // ==========================================================
  // 4. LOGIN FORM HANDLER
  // ==========================================================

  const loginForm =
    document.getElementById(
      'login-form'
    );


  if (loginForm) {

    loginForm.addEventListener(
      'submit',
      async (e) => {

        e.preventDefault();


        const submitBtn =
          loginForm.querySelector(
            'button[type="submit"]'
          );

        const originalText =
          submitBtn.innerHTML;


        const email =
          document.getElementById(
            'email'
          ).value.trim();


        const password =
          document.getElementById(
            'password'
          ).value;


        const rememberMe =
          document.getElementById(
            'rememberMe'
          )?.checked || false;


        try {

          submitBtn.disabled = true;

          submitBtn.innerHTML =
            '<i class="fa-solid fa-spinner fa-spin me-2"></i> Signing In...';


          const res =
            await API.post(
              '/auth/login',
              {
                email,
                password,
                rememberMe,
              }
            );


          showToast(
            'Login successful! Redirecting...',
            'success'
          );


          Auth.setUserSession(
            res.token,
            res.user
          );


          setTimeout(() => {

            Auth.redirectToRoleDashboard(
              res.user.role
            );

          }, 1000);


        } catch (err) {

          // ==================================================
          // UNVERIFIED ACCOUNT
          // ==================================================

          if (
            err.message &&
            err.message
              .toLowerCase()
              .includes('not verified')
          ) {

            showToast(
              err.message,
              'warning'
            );


            // If backend returns demo OTP through
            // the API error response, save it.
            //
            // API implementation may expose the
            // response data as err.data.
            if (
              err.data &&
              err.data.demoMode === true &&
              err.data.demoOTP
            ) {

              sessionStorage.setItem(
                'copilot_demo_otp',
                err.data.demoOTP
              );
            }


            sessionStorage.setItem(
              'copilot_verify_email',
              email
            );


            setTimeout(() => {

              window.location.href =
                `/pages/verify-otp.html?email=${encodeURIComponent(email)}`;

            }, 1500);


          } else {

            showToast(
              err.message,
              'error'
            );
          }


        } finally {

          submitBtn.disabled = false;

          submitBtn.innerHTML =
            originalText;
        }
      }
    );
  }


  // ==========================================================
  // 5. LOGOUT BUTTON LISTENERS
  // ==========================================================

  document
    .querySelectorAll('.btn-action-logout')
    .forEach((btn) => {

      btn.addEventListener(
        'click',
        (e) => {

          e.preventDefault();

          Auth.logout();
        }
      );
    });

});
