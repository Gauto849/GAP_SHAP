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
  // 1. Controls whether the user can sign in and allows custom redirection paths
  async signIn({ user }) {
    if (!user.email) {
      return false; // Reject sign-in completely if email is missing
    }

    try {
      // Connect to MongoDB
      await connectDb();

      // Check if this email already exists in our collection
      const existingUser = await User.findOne({ email: user.email.toLowerCase().trim() });

      if (existingUser) {
        console.log(`🔑 Existing user logged in, routing directly to application: ${user.email}`);
        return true; // Proceed normally to default redirect page (e.g., /chat)
      } else {
        console.log(`🚀 New OAuth user detected, redirecting to account creation page: ${user.email}`);
        // Cancel the standard flow and redirect them to fill out their profile details
        return `/create-ac?email=${encodeURIComponent(user.email.toLowerCase().trim())}`;
      }
    } catch (error) {
      console.error("❌ Error running database validation check during sign-in:", error);
      return false; // Abort login if database operation fails entirely
    }
  },

  // 2. Encrypts and passes user info into the JWT token
  async jwt({ token, user, trigger, session }) {
    // FLOW A: Handle manual client-side profile updates (On successful submit from /create-ac)
    if (trigger === "update" && session) {
      if (session.username) token.username = session.username;
      if (session.image) token.image = session.image; 


      console.log(token);
      
      return token; // Return early to cleanly persist state changes
    }

    // FLOW B: Initial Sign-In (Runs right after a successful provider verification)
    if (user) {
      try {
        await connectDb();
        
        const dbUser = await User.findOne({ email: user.email?.toLowerCase().trim() });

        if (dbUser) {
          // User exists! Load database fields onto the token context
          token.username = dbUser.username || "";
          token.image = dbUser.pfp || dbUser.image || "";
        } else {
          // New OAuth user: Keep these blank so they are forced through account creation fields
          token.username = "";
          token.image = ""; 
        }
      } catch (error) {
        console.error("Mongoose lookup error inside NextAuth JWT callback:", error);
        token.username = "";
        token.image = "";
      }
    }

    // FLOW C: Session Persistence (Runs on subsequent cycles/page refreshes)
    token.username = token.username || "";
    token.image = token.image || "";

    return token;
  },

  // 3. Exposes the encrypted token variables safely to client-side session contexts
  async session({ session, token }) {
    if (token && session.user) {
      session.user.username = token.username;
      session.user.image = token.image; 
    }
    return session;
  },
},
});