const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: User role '${req.user.role}' is not authorized to access this resource.`,
      });
    }

    // Additional check for recruiters: must be approved by admin
    if (req.user.role === 'recruiter' && !req.user.isApproved) {
      return res.status(403).json({
        success: false,
        message: 'Your recruiter account is pending administrator review and approval.',
        pendingApproval: true,
      });
    }

    next();
  };
};

module.exports = { authorize };
