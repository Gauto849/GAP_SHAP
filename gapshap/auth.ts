// auth.ts
import NextAuth from "next-auth"
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"

// 1. Import your Mongoose model and connection function 
// Using accurate relative paths to target your App directory setup
import connectDb from './app/db'
import User from './app/models/User'

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
  ],
  callbacks: {
    // 2. THE SIGN-IN INTERCEPTOR & ONBOARDING ROUTER
    async signIn({ user }) {
      if (!user.email) {
        return false; // Reject sign-in if email is missing
      }

      try {
        // Ensure MongoDB is connected via Mongoose
        await connectDb();

        // Check if this email already exists in our collection
        const existingUser = await User.findOne({ email: user.email.toLowerCase().trim() });

        if (existingUser) {
          console.log(`🔑 Existing user logged in, routing directly to chat: ${user.email}`);
          return true; // Proceed normally to default redirect page (e.g., /chat)
        } else {
          console.log(`🚀 New OAuth user detected, redirecting to account creation page: ${user.email}`);
          return `/create-ac?email=${encodeURIComponent(user.email)}`;
        }
      } catch (error) {
        console.error("❌ Error running database validation check during sign-in:", error);
        return false; // Abort login if database operation fails entirely
      }
    },

    // 3. Inject the real MongoDB details into the JWT token
    async jwt({ token, user, trigger, session }) {
      // FLOW A: Handle manual client-side profile updates (Registration Page)
      if (trigger === "update" && session) {
        if (session.username) token.username = session.username;
        if (session.image) token.image = session.image; 
        return token; // Return early to save state changes cleanly
      }

      // FLOW B: Initial Sign-In (Runs only once when user logs in)
      if (user) {
        try {
          // Make sure mongoose is active
          await connectDb();
          
          // Use your Mongoose User model directly instead of the native driver clientPromise!
          const dbUser = await User.findOne({ email: user.email?.toLowerCase().trim() });

          console.log("=== Found User Document in JWT Call ===", dbUser);

          if (dbUser) {
            token.username = dbUser.username || "";
            // Pull from your custom pfp field directly!
            token.image = dbUser.pfp || dbUser.image || user.image || "";
          } else {
            token.username = "";
            token.image = user.image || "";
          }
        } catch (error) {
          console.error("Mongoose lookup error inside entertainment JWT callback:", error);
          token.username = "";
          token.image = user.image || "";
        }
      }

      // FLOW C: Session Persistence (Runs on page refreshes / subsequent cycles)
      token.username = token.username || "";
      token.image = token.image || "";

      return token;
    },

    // 4. Pass the token data down to the client-side session context cleanly
    async session({ session, token }) {
      // Map the updated token details into the active session object
      if (token && session.user) {
        session.user.username = token.username;
        session.user.image = token.image; 
      }
      return session;
    },
  },
});